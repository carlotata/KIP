import crypto from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { loginAccountSchema, registerAccountSchema } from '@kip/validation';
import { PrismaService } from '../../database/prisma.service';

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    username: string;
    displayName: string;
  };
}

interface StoredUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  passwordHash: string;
}

interface StoredRefreshToken {
  tokenHash: string;
  userId: string;
  familyId: string;
  expiresAt: number;
  revokedAt: number | null;
}

const DUMMY_ARGON2_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$c29tZXNhbHRmb3J0aW1pbmc$8w8sN8c8p1J9c4v6x0Y2z3A4B5C6D7E8F9G0H1I2J3K';

/**
 * Production-grade authentication service backed by Neon PostgreSQL via PrismaService
 * (with in-memory fallback when instantiated without PrismaService in isolated unit tests).
 */
@Injectable()
export class AuthService {
  private readonly usersByEmail = new Map<string, StoredUser>();
  private readonly usernames = new Set<string>();
  private readonly refreshTokens = new Map<string, StoredRefreshToken>();

  constructor(@Optional() private readonly prisma?: PrismaService) {}

  private get accessSecret(): string {
    return process.env.JWT_ACCESS_SECRET || 'dev-only-change-me-access-secret-64-chars';
  }

  private get refreshTtlMs(): number {
    const days = Number(process.env.JWT_REFRESH_TTL_DAYS || 30);
    return days * 24 * 60 * 60 * 1000;
  }

  public async register(input: unknown): Promise<AuthTokenPair> {
    const parsed = registerAccountSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((i) => i.message).join('; '));
    }

    const { email, username, displayName, password } = parsed.data;
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    if (this.prisma) {
      const [existingEmail, existingUsername] = await Promise.all([
        this.prisma.user.findUnique({ where: { email }, select: { id: true } }),
        this.prisma.profile.findUnique({ where: { username }, select: { userId: true } }),
      ]);
      if (existingEmail || existingUsername) {
        throw new ConflictException('Unable to register with the provided credentials.');
      }

      const created = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          profile: {
            create: {
              username,
              displayName,
              defaultVisibility: 'private',
            },
          },
        },
        include: { profile: true },
      });

      return this.issueTokenPair(
        {
          id: created.id,
          email: created.email,
          username: created.profile!.username,
          displayName: created.profile!.displayName,
          passwordHash: created.passwordHash,
        },
        crypto.randomUUID(),
      );
    }

    if (this.usersByEmail.has(email) || this.usernames.has(username)) {
      throw new ConflictException('Unable to register with the provided credentials.');
    }

    const user: StoredUser = {
      id: crypto.randomUUID(),
      email,
      username,
      displayName,
      passwordHash,
    };

    this.usersByEmail.set(email, user);
    this.usernames.add(username);

    return this.issueTokenPair(user, crypto.randomUUID());
  }

  public async login(input: unknown): Promise<AuthTokenPair> {
    const parsed = loginAccountSchema.safeParse(input);
    if (!parsed.success) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const { email, password } = parsed.data;
    let user: StoredUser | null = null;

    if (this.prisma) {
      const dbUser = await this.prisma.user.findUnique({
        where: { email },
        include: { profile: true },
      });
      if (dbUser && !dbUser.deletedAt && dbUser.profile) {
        user = {
          id: dbUser.id,
          email: dbUser.email,
          username: dbUser.profile.username,
          displayName: dbUser.profile.displayName,
          passwordHash: dbUser.passwordHash,
        };
      }
    } else {
      user = this.usersByEmail.get(email) ?? null;
    }

    // Mitigate account enumeration via timing
    const hashToCheck = user ? user.passwordHash : DUMMY_ARGON2_HASH;
    let valid = false;
    try {
      valid = await argon2.verify(hashToCheck, password);
    } catch {
      valid = false;
    }

    if (!user || !valid) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    return this.issueTokenPair(user, crypto.randomUUID());
  }

  public async rotateRefreshToken(rawRefreshToken: string): Promise<AuthTokenPair> {
    const tokenHash = this.hashToken(rawRefreshToken);

    if (this.prisma) {
      const stored = await this.prisma.refreshToken.findUnique({
        where: { tokenHash },
        include: { user: { include: { profile: true } } },
      });

      if (!stored) {
        throw new UnauthorizedException('Invalid refresh token.');
      }

      if (stored.revokedAt !== null) {
        await this.prisma.refreshToken.updateMany({
          where: { familyId: stored.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw new UnauthorizedException('Refresh token reuse detected. Session family revoked.');
      }

      if (Date.now() > stored.expiresAt.getTime()) {
        await this.prisma.refreshToken.update({
          where: { id: stored.id },
          data: { revokedAt: new Date() },
        });
        throw new UnauthorizedException('Refresh token expired.');
      }

      await this.prisma.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date() },
      });

      if (!stored.user || stored.user.deletedAt || !stored.user.profile) {
        throw new UnauthorizedException('Account no longer exists.');
      }

      return this.issueTokenPair(
        {
          id: stored.user.id,
          email: stored.user.email,
          username: stored.user.profile.username,
          displayName: stored.user.profile.displayName,
          passwordHash: stored.user.passwordHash,
        },
        stored.familyId,
      );
    }

    const stored = this.refreshTokens.get(tokenHash);
    if (!stored) {
      throw new UnauthorizedException('Invalid refresh token.');
    }
    if (stored.revokedAt !== null) {
      this.revokeFamilyMemory(stored.familyId);
      throw new UnauthorizedException('Refresh token reuse detected. Session family revoked.');
    }
    if (Date.now() > stored.expiresAt) {
      stored.revokedAt = Date.now();
      throw new UnauthorizedException('Refresh token expired.');
    }

    stored.revokedAt = Date.now();
    const user = Array.from(this.usersByEmail.values()).find((u) => u.id === stored.userId);
    if (!user) {
      throw new UnauthorizedException('Account no longer exists.');
    }
    return this.issueTokenPair(user, stored.familyId);
  }

  public async revokeRefreshToken(rawRefreshToken: string): Promise<void> {
    const tokenHash = this.hashToken(rawRefreshToken);
    if (this.prisma) {
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return;
    }

    const stored = this.refreshTokens.get(tokenHash);
    if (stored) {
      stored.revokedAt = Date.now();
    }
  }

  public verifyAccessToken(token: string): { sub: string; username: string } {
    try {
      const payload = jwt.verify(token, this.accessSecret) as {
        sub: string;
        username: string;
      };
      return { sub: payload.sub, username: payload.username };
    } catch {
      throw new UnauthorizedException('Invalid or expired access token.');
    }
  }

  private async issueTokenPair(user: StoredUser, familyId: string): Promise<AuthTokenPair> {
    const accessToken = jwt.sign(
      { sub: user.id, username: user.username },
      this.accessSecret,
      { expiresIn: '15m' },
    );

    const refreshToken = crypto.randomBytes(48).toString('base64url');
    const tokenHash = this.hashToken(refreshToken);
    const expiresAtMs = Date.now() + this.refreshTtlMs;

    if (this.prisma) {
      await this.prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash,
          familyId,
          expiresAt: new Date(expiresAtMs),
        },
      });
    } else {
      this.refreshTokens.set(tokenHash, {
        tokenHash,
        userId: user.id,
        familyId,
        expiresAt: expiresAtMs,
        revokedAt: null,
      });
    }

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        displayName: user.displayName,
      },
    };
  }

  private revokeFamilyMemory(familyId: string): void {
    const now = Date.now();
    for (const token of this.refreshTokens.values()) {
      if (token.familyId === familyId && token.revokedAt === null) {
        token.revokedAt = now;
      }
    }
  }

  private hashToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }
}
