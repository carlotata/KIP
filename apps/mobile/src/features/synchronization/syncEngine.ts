import type { SyncOperation } from '@kip/shared-types';

export interface SyncTransport {
  pushBatch(params: {
    checkpoint: string | null;
    operations: Array<{
      idempotencyKey: string;
      entityType: SyncOperation['entityType'];
      entityId: string;
      operation: SyncOperation['operation'];
      clientUpdatedAt: number;
      payload: Record<string, unknown>;
    }>;
  }): Promise<{
    acceptedKeys: string[];
    conflicts: Array<{ idempotencyKey: string; serverUpdatedAt: number; reason: string }>;
    newCheckpoint: string;
  }>;
}

export interface SyncReconciliationResult {
  syncedCount: number;
  conflictCount: number;
  failedCount: number;
  newCheckpoint: string | null;
}

/**
 * Computes exponential backoff delay (capped at 15 minutes) for failed sync retries.
 */
export function computeBackoffMs(retryCount: number, baseMs = 2_000): number {
  const maxMs = 15 * 60 * 1000;
  return Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, retryCount)));
}

/**
 * Conflict resolution rule: local database is authoritative for newer local edits.
 * Never overwrite newer local data with stale server data.
 */
export function shouldAcceptServerRecord(
  localUpdatedAt: number,
  serverUpdatedAt: number,
): boolean {
  return serverUpdatedAt > localUpdatedAt;
}

/**
 * Local-first transactional outbox sync engine.
 * Failures never delete or corrupt local activities; operations stay queued for retry.
 */
export class LocalFirstSyncEngine {
  private readonly transport: SyncTransport;

  constructor(transport: SyncTransport) {
    this.transport = transport;
  }

  public async flushOutbox(
    pendingOps: SyncOperation[],
    checkpoint: string | null,
    nowMs = Date.now(),
  ): Promise<{
    updatedOps: SyncOperation[];
    summary: SyncReconciliationResult;
  }> {
    const eligible = pendingOps.filter(
      (op) =>
        (op.status === 'pending' || op.status === 'failed') &&
        (op.nextRetryAt === null || op.nextRetryAt <= nowMs),
    );

    if (eligible.length === 0) {
      return {
        updatedOps: pendingOps,
        summary: {
          syncedCount: 0,
          conflictCount: 0,
          failedCount: 0,
          newCheckpoint: checkpoint,
        },
      };
    }

    try {
      const response = await this.transport.pushBatch({
        checkpoint,
        operations: eligible.map((op) => ({
          idempotencyKey: op.idempotencyKey,
          entityType: op.entityType,
          entityId: op.entityId,
          operation: op.operation,
          clientUpdatedAt: op.updatedAt,
          payload: JSON.parse(op.payloadJson) as Record<string, unknown>,
        })),
      });

      const acceptedSet = new Set(response.acceptedKeys);
      const conflictMap = new Map(response.conflicts.map((c) => [c.idempotencyKey, c]));

      const updatedOps = pendingOps.map((op): SyncOperation => {
        if (acceptedSet.has(op.idempotencyKey)) {
          return { ...op, status: 'completed', lastError: null, updatedAt: nowMs };
        }
        const conflict = conflictMap.get(op.idempotencyKey);
        if (conflict) {
          return {
            ...op,
            status: 'conflict',
            lastError: conflict.reason,
            updatedAt: nowMs,
          };
        }
        return op;
      });

      return {
        updatedOps,
        summary: {
          syncedCount: acceptedSet.size,
          conflictCount: conflictMap.size,
          failedCount: 0,
          newCheckpoint: response.newCheckpoint,
        },
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Network unavailable';
      const eligibleIds = new Set(eligible.map((e) => e.id));
      const updatedOps = pendingOps.map((op): SyncOperation => {
        if (!eligibleIds.has(op.id)) return op;
        const nextRetry = op.retryCount + 1;
        return {
          ...op,
          status: 'failed',
          retryCount: nextRetry,
          nextRetryAt: nowMs + computeBackoffMs(nextRetry),
          lastError: errMsg,
          updatedAt: nowMs,
        };
      });

      return {
        updatedOps,
        summary: {
          syncedCount: 0,
          conflictCount: 0,
          failedCount: eligible.length,
          newCheckpoint: checkpoint,
        },
      };
    }
  }
}

/**
 * Safe guest-to-account migration: re-assigns ownership of all guest-created local records
 * to the newly registered userId without deleting or overwriting anything.
 */
export function migrateGuestRecordsToUser<T extends { userId: string | null }>(
  records: T[],
  newUserId: string,
): T[] {
  return records.map((rec) => (rec.userId === null ? { ...rec, userId: newUserId } : rec));
}
