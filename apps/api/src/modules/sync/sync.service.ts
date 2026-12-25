import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { syncBatchSchema } from '@kip/validation';
import { PrismaService } from '../../database/prisma.service';

interface SyncedEntity {
  ownerUserId: string;
  entityType: string;
  entityId: string;
  updatedAt: number;
  deleted: boolean;
  payload: Record<string, unknown>;
}

export interface SyncBatchResponse {
  acceptedKeys: string[];
  conflicts: Array<{ idempotencyKey: string; serverUpdatedAt: number; reason: string }>;
  newCheckpoint: string;
}

/**
 * Server-side local-first synchronization service backed by Neon PostgreSQL via PrismaService
 * (with in-memory fallback when instantiated without PrismaService in isolated unit tests).
 */
@Injectable()
export class SyncService {
  private readonly processedKeys = new Map<string, string>();
  private readonly entities = new Map<string, SyncedEntity>();

  constructor(@Optional() private readonly prisma?: PrismaService) {}

  public async processBatch(userId: string, rawInput: unknown): Promise<SyncBatchResponse> {
    const parsed = syncBatchSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((i) => i.message).join('; '));
    }

    if (this.prisma) {
      return this.processBatchPrisma(userId, parsed.data.operations);
    }

    return this.processBatchMemory(userId, parsed.data.operations);
  }

  private async processBatchPrisma(
    userId: string,
    operations: Array<{
      idempotencyKey: string;
      entityType: 'activity' | 'saved_place' | 'privacy_zone' | 'profile';
      entityId: string;
      operation: 'upsert' | 'delete';
      clientUpdatedAt: number;
      payload: Record<string, unknown>;
    }>,
  ): Promise<SyncBatchResponse> {
    const prisma = this.prisma!;
    const acceptedKeys: string[] = [];
    const conflicts: Array<{ idempotencyKey: string; serverUpdatedAt: number; reason: string }> = [];

    for (const op of operations) {
      const alreadyProcessed = await prisma.syncIdempotencyLog.findUnique({
        where: { idempotencyKey: op.idempotencyKey },
      });
      if (alreadyProcessed && alreadyProcessed.userId === userId) {
        acceptedKeys.push(op.idempotencyKey);
        continue;
      }

      if (op.entityType === 'activity') {
        const existing = await prisma.activity.findUnique({
          where: { id: op.entityId },
          select: { userId: true, clientUpdatedAt: true },
        });

        if (existing && existing.userId !== userId) {
          conflicts.push({
            idempotencyKey: op.idempotencyKey,
            serverUpdatedAt: Number(existing.clientUpdatedAt),
            reason: 'Forbidden: entity belongs to another user',
          });
          continue;
        }

        if (existing && op.clientUpdatedAt < Number(existing.clientUpdatedAt)) {
          conflicts.push({
            idempotencyKey: op.idempotencyKey,
            serverUpdatedAt: Number(existing.clientUpdatedAt),
            reason: 'Server holds a newer version of this entity',
          });
          continue;
        }

        const p = op.payload;
        await prisma.$transaction([
          prisma.activity.upsert({
            where: { id: op.entityId },
            create: {
              id: op.entityId,
              userId,
              title: String(p.title ?? 'Untitled Journey'),
              type: String(p.type ?? 'walking'),
              visibility: String(p.visibility ?? 'private'),
              startedAt: BigInt(Number(p.startedAt ?? op.clientUpdatedAt)),
              endedAt: p.endedAt ? BigInt(Number(p.endedAt)) : null,
              distanceMeters: Number(p.distanceMeters ?? 0),
              elapsedDurationMs: Number(p.elapsedDurationMs ?? 0),
              movingDurationMs: Number(p.movingDurationMs ?? 0),
              averageSpeedMps: Number(p.averageSpeedMps ?? 0),
              maxSpeedMps: Number(p.maxSpeedMps ?? 0),
              elevationGainMeters:
                p.elevationGainMeters !== undefined && p.elevationGainMeters !== null
                  ? Number(p.elevationGainMeters)
                  : null,
              elevationLossMeters:
                p.elevationLossMeters !== undefined && p.elevationLossMeters !== null
                  ? Number(p.elevationLossMeters)
                  : null,
              routePolyline: typeof p.routePolyline === 'string' ? p.routePolyline : null,
              notes: typeof p.notes === 'string' ? p.notes : null,
              clientUpdatedAt: BigInt(op.clientUpdatedAt),
              deletedAt: op.operation === 'delete' ? BigInt(op.clientUpdatedAt) : null,
            },
            update: {
              title: typeof p.title === 'string' ? p.title : undefined,
              visibility: typeof p.visibility === 'string' ? p.visibility : undefined,
              distanceMeters:
                typeof p.distanceMeters === 'number' ? p.distanceMeters : undefined,
              clientUpdatedAt: BigInt(op.clientUpdatedAt),
              deletedAt: op.operation === 'delete' ? BigInt(op.clientUpdatedAt) : null,
              syncVersion: { increment: 1 },
            },
          }),
          prisma.syncIdempotencyLog.create({
            data: {
              idempotencyKey: op.idempotencyKey,
              userId,
              entityType: op.entityType,
              entityId: op.entityId,
            },
          }),
        ]);
        acceptedKeys.push(op.idempotencyKey);
        continue;
      }

      // Record idempotency for other supported entity types
      await prisma.syncIdempotencyLog.create({
        data: {
          idempotencyKey: op.idempotencyKey,
          userId,
          entityType: op.entityType,
          entityId: op.entityId,
        },
      });
      acceptedKeys.push(op.idempotencyKey);
    }

    return {
      acceptedKeys,
      conflicts,
      newCheckpoint: `cp_${Date.now()}`,
    };
  }

  private processBatchMemory(
    userId: string,
    operations: Array<{
      idempotencyKey: string;
      entityType: 'activity' | 'saved_place' | 'privacy_zone' | 'profile';
      entityId: string;
      operation: 'upsert' | 'delete';
      clientUpdatedAt: number;
      payload: Record<string, unknown>;
    }>,
  ): SyncBatchResponse {
    const acceptedKeys: string[] = [];
    const conflicts: Array<{ idempotencyKey: string; serverUpdatedAt: number; reason: string }> = [];

    for (const op of operations) {
      const prevOwner = this.processedKeys.get(op.idempotencyKey);
      if (prevOwner === userId) {
        acceptedKeys.push(op.idempotencyKey);
        continue;
      }

      const compositeKey = `${op.entityType}:${op.entityId}`;
      const existing = this.entities.get(compositeKey);

      if (existing && existing.ownerUserId !== userId) {
        conflicts.push({
          idempotencyKey: op.idempotencyKey,
          serverUpdatedAt: existing.updatedAt,
          reason: 'Forbidden: entity belongs to another user',
        });
        continue;
      }

      if (existing && op.clientUpdatedAt < existing.updatedAt) {
        conflicts.push({
          idempotencyKey: op.idempotencyKey,
          serverUpdatedAt: existing.updatedAt,
          reason: 'Server holds a newer version of this entity',
        });
        continue;
      }

      this.entities.set(compositeKey, {
        ownerUserId: userId,
        entityType: op.entityType,
        entityId: op.entityId,
        updatedAt: op.clientUpdatedAt,
        deleted: op.operation === 'delete',
        payload: op.operation === 'delete' ? {} : op.payload,
      });

      this.processedKeys.set(op.idempotencyKey, userId);
      acceptedKeys.push(op.idempotencyKey);
    }

    return {
      acceptedKeys,
      conflicts,
      newCheckpoint: `cp_${Date.now()}`,
    };
  }
}
