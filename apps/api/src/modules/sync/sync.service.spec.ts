import { describe, expect, it } from 'vitest';
import { SyncService } from './sync.service';

describe('SyncService authorization and conflict rules', () => {
  it('deduplicates idempotent operations, blocks cross-user IDOR overwrites, and flags stale conflicts', async () => {
    const sync = new SyncService();
    const key1 = '11111111-1111-4111-8111-111111111111';
    const key2 = '22222222-2222-4222-8222-222222222222';
    const key3 = '33333333-3333-4333-8333-333333333333';

    // User A syncs an activity at t=5000
    const r1 = await sync.processBatch('user-a', {
      checkpoint: null,
      operations: [
        {
          idempotencyKey: key1,
          entityType: 'activity',
          entityId: 'act-1',
          operation: 'upsert',
          clientUpdatedAt: 5000,
          payload: { title: 'Morning Trail' },
        },
      ],
    });
    expect(r1.acceptedKeys).toEqual([key1]);
    expect(r1.conflicts).toHaveLength(0);

    // User B tries to overwrite User A's activity -> MUST be rejected (IDOR protection)
    const r2 = await sync.processBatch('user-b', {
      checkpoint: null,
      operations: [
        {
          idempotencyKey: key2,
          entityType: 'activity',
          entityId: 'act-1',
          operation: 'upsert',
          clientUpdatedAt: 6000,
          payload: { title: 'Hijacked' },
        },
      ],
    });
    expect(r2.acceptedKeys).toHaveLength(0);
    expect(r2.conflicts[0]!.reason).toContain('Forbidden');

    // User A sends stale update (t=4000 < 5000) -> conflict detected
    const r3 = await sync.processBatch('user-a', {
      checkpoint: null,
      operations: [
        {
          idempotencyKey: key3,
          entityType: 'activity',
          entityId: 'act-1',
          operation: 'upsert',
          clientUpdatedAt: 4000,
          payload: { title: 'Stale Title' },
        },
      ],
    });
    expect(r3.conflicts[0]!.reason).toContain('newer version');
  });
});
