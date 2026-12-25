import { describe, expect, it } from 'vitest';
import { AuthService } from './auth.service';

describe('AuthService security controls', () => {
  it('registers with Argon2id, logs in, rotates refresh token, and revokes family on token reuse', async () => {
    const auth = new AuthService();

    const reg = await auth.register({
      email: 'pathfinder@kip.app',
      username: 'kip_user',
      displayName: 'KIP Pathfinder',
      password: 'VeryStrongPassword123',
    });

    expect(reg.accessToken).toBeTruthy();
    expect(reg.refreshToken).toBeTruthy();
    const verified = auth.verifyAccessToken(reg.accessToken);
    expect(verified.sub).toBe(reg.user.id);

    // Rotate refresh token once
    const rotated = await auth.rotateRefreshToken(reg.refreshToken);
    expect(rotated.refreshToken).not.toBe(reg.refreshToken);

    // Replaying the old refresh token MUST fail AND revoke the newly issued sibling token
    await expect(auth.rotateRefreshToken(reg.refreshToken)).rejects.toThrow(/revoked/i);
    await expect(auth.rotateRefreshToken(rotated.refreshToken)).rejects.toThrow(/revoked/i);
  });

  it('returns identical generic error for unknown email and wrong password (anti-enumeration)', async () => {
    const auth = new AuthService();
    await auth.register({
      email: 'real@kip.app',
      username: 'real_user',
      displayName: 'Real User',
      password: 'VeryStrongPassword123',
    });

    await expect(
      auth.login({ email: 'nonexistent@kip.app', password: 'WrongPassword123' }),
    ).rejects.toThrow('Invalid email or password.');

    await expect(
      auth.login({ email: 'real@kip.app', password: 'WrongPassword123' }),
    ).rejects.toThrow('Invalid email or password.');
  });
});
