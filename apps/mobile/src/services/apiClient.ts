import { eq, inArray, or } from 'drizzle-orm';
import type { UserProfile } from '@kip/shared-types';
import { secureAuthStorage } from './secureStorage';
import { getKipDatabase } from '../database/client';
import { syncOperations } from '../database/schema';

export function getApiBaseUrl(): string {
  return (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000/api/v1').replace(/\/+$/, '');
}

interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    username: string;
    displayName: string;
  };
}

async function parseError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string | string[] };
    if (Array.isArray(body.message)) return body.message.join('; ');
    if (typeof body.message === 'string') return body.message;
  } catch {
    // ignore JSON parse failure
  }
  return `Request failed (HTTP ${res.status})`;
}

export async function registerWithApi(input: {
  email: string;
  username: string;
  displayName: string;
  password: string;
}): Promise<UserProfile> {
  const res = await fetch(`${getApiBaseUrl()}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const data = (await res.json()) as AuthResponse;
  await secureAuthStorage.saveTokens(data.accessToken, data.refreshToken, data.user.id);
  const now = Date.now();
  return {
    id: data.user.id,
    username: data.user.username,
    displayName: data.user.displayName,
    email: data.user.email,
    avatarUrl: null,
    bio: null,
    isGuest: false,
    defaultVisibility: 'private',
    createdAt: now,
    updatedAt: now,
  };
}

export async function loginWithApi(input: {
  email: string;
  password: string;
}): Promise<UserProfile> {
  const res = await fetch(`${getApiBaseUrl()}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const data = (await res.json()) as AuthResponse;
  await secureAuthStorage.saveTokens(data.accessToken, data.refreshToken, data.user.id);
  const now = Date.now();
  return {
    id: data.user.id,
    username: data.user.username,
    displayName: data.user.displayName,
    email: data.user.email,
    avatarUrl: null,
    bio: null,
    isGuest: false,
    defaultVisibility: 'private',
    createdAt: now,
    updatedAt: now,
  };
}

export async function logoutFromApi(): Promise<void> {
  const refreshToken = await secureAuthStorage.getRefreshToken();
  if (refreshToken) {
    try {
      await fetch(`${getApiBaseUrl()}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // Offline logout still clears local credentials cleanly
    }
  }
  await secureAuthStorage.clearSession();
}

export async function syncPendingOutboxWithApi(): Promise<{
  syncedCount: number;
  conflictCount: number;
  message: string;
}> {
  let accessToken = await secureAuthStorage.getAccessToken();
  if (!accessToken) {
    return {
      syncedCount: 0,
      conflictCount: 0,
      message: 'Sign in to sync your local SQLite outbox to Neon PostgreSQL.',
    };
  }

  let db;
  try {
    db = getKipDatabase();
  } catch {
    return {
      syncedCount: 0,
      conflictCount: 0,
      message: 'Local database is still initializing.',
    };
  }

  const pending = await db
    .select()
    .from(syncOperations)
    .where(or(eq(syncOperations.status, 'pending'), eq(syncOperations.status, 'failed')))
    .limit(50);

  if (pending.length === 0) {
    return {
      syncedCount: 0,
      conflictCount: 0,
      message: 'Everything is already synced with Neon PostgreSQL.',
    };
  }

  const body = JSON.stringify({
    checkpoint: null,
    operations: pending.map((op) => ({
      idempotencyKey: op.idempotencyKey,
      entityType: op.entityType,
      entityId: op.entityId,
      operation: op.operation,
      clientUpdatedAt: op.updatedAt,
      payload: JSON.parse(op.payloadJson) as Record<string, unknown>,
    })),
  });

  let res = await fetch(`${getApiBaseUrl()}/sync/batch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body,
  });

  // One automatic refresh attempt on expired access token
  if (res.status === 401) {
    const refreshToken = await secureAuthStorage.getRefreshToken();
    if (refreshToken) {
      const refRes = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (refRes.ok) {
        const refreshed = (await refRes.json()) as AuthResponse;
        await secureAuthStorage.saveTokens(
          refreshed.accessToken,
          refreshed.refreshToken,
          refreshed.user.id,
        );
        accessToken = refreshed.accessToken;
        res = await fetch(`${getApiBaseUrl()}/sync/batch`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body,
        });
      }
    }
  }

  if (!res.ok) {
    throw new Error(await parseError(res));
  }

  const result = (await res.json()) as {
    acceptedKeys: string[];
    conflicts: Array<{ idempotencyKey: string; reason: string }>;
  };

  if (result.acceptedKeys.length > 0) {
    await db
      .update(syncOperations)
      .set({ status: 'completed', lastError: null, updatedAt: Date.now() })
      .where(inArray(syncOperations.idempotencyKey, result.acceptedKeys));
  }

  return {
    syncedCount: result.acceptedKeys.length,
    conflictCount: result.conflicts.length,
    message: `Synced ${result.acceptedKeys.length} item(s) to Neon PostgreSQL${
      result.conflicts.length > 0 ? ` (${result.conflicts.length} conflict(s))` : ''
    }.`,
  };
}
