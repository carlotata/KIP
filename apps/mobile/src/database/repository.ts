import { desc, asc, isNull, eq } from 'drizzle-orm';
import type {
  ActivityRecord,
  AppSettings,
  ChatMessage,
  GpsSample,
  PrivacyZone,
  SavedPlace,
} from '@kip/shared-types';
import { getKipDatabase } from './client';
import {
  activities,
  activityPoints,
  appSettings,
  conversations,
  messages,
  privacyZones,
  savedPlaces,
  syncOperations,
} from './schema';

export interface HydratedKipData {
  activities: ActivityRecord[];
  activeActivity: ActivityRecord | null;
  savedPlaces: SavedPlace[];
  privacyZones: PrivacyZone[];
  messages: ChatMessage[];
  settingsPatch: Partial<AppSettings> | null;
}

function safeDb() {
  try {
    return getKipDatabase();
  } catch {
    return null;
  }
}

export async function hydrateStoreFromDatabase(): Promise<HydratedKipData | null> {
  const db = safeDb();
  if (!db) return null;

  const [actRows, placeRows, zoneRows, msgRows, settingRows] = await Promise.all([
    db
      .select()
      .from(activities)
      .where(isNull(activities.deletedAt))
      .orderBy(desc(activities.startedAt))
      .limit(200),
    db
      .select()
      .from(savedPlaces)
      .where(isNull(savedPlaces.deletedAt))
      .orderBy(desc(savedPlaces.createdAt))
      .limit(200),
    db.select().from(privacyZones).orderBy(desc(privacyZones.createdAt)).limit(50),
    db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, 'default'))
      .orderBy(asc(messages.createdAt))
      .limit(100),
    db.select().from(appSettings).where(eq(appSettings.key, 'app_settings')).limit(1),
  ]);

  const mappedActivities: ActivityRecord[] = actRows.map((r) => ({
    id: r.id,
    userId: r.userId,
    title: r.title,
    type: r.type as ActivityRecord['type'],
    status: r.status as ActivityRecord['status'],
    visibility: r.visibility as ActivityRecord['visibility'],
    startedAt: r.startedAt,
    endedAt: r.endedAt,
    distanceMeters: r.distanceMeters,
    elapsedDurationMs: r.elapsedDurationMs,
    movingDurationMs: r.movingDurationMs,
    averageSpeedMps: r.averageSpeedMps,
    maxSpeedMps: r.maxSpeedMps,
    elevationGainMeters: r.elevationGainMeters,
    elevationLossMeters: r.elevationLossMeters,
    startLat: r.startLat,
    startLng: r.startLng,
    endLat: r.endLat,
    endLng: r.endLng,
    destinationId: r.destinationId,
    arrivedAtDestination: r.arrivedAtDestination,
    routePolyline: r.routePolyline,
    notes: r.notes,
    updatedAt: r.updatedAt,
    deletedAt: r.deletedAt,
    syncVersion: r.syncVersion,
  }));

  const activeActivity =
    mappedActivities.find((a) => a.status === 'recording' || a.status === 'paused') ?? null;
  const completedActivities = mappedActivities.filter(
    (a) => a.status !== 'recording' && a.status !== 'paused',
  );

  const mappedPlaces: SavedPlace[] = placeRows.map((p) => ({
    id: p.id,
    userId: p.userId,
    name: p.name,
    label: p.label as SavedPlace['label'],
    latitude: p.latitude,
    longitude: p.longitude,
    address: p.address,
    notes: p.notes,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    deletedAt: p.deletedAt,
  }));

  const mappedZones: PrivacyZone[] = zoneRows.map((z) => ({
    id: z.id,
    userId: z.userId,
    name: z.name,
    centerLat: z.centerLat,
    centerLng: z.centerLng,
    radiusMeters: z.radiusMeters,
    enabled: z.enabled,
    createdAt: z.createdAt,
    updatedAt: z.updatedAt,
  }));

  const mappedMessages: ChatMessage[] = msgRows.map((m) => ({
    id: m.id,
    conversationId: m.conversationId,
    role: m.role as ChatMessage['role'],
    content: m.content,
    toolCallsUsed: JSON.parse(m.toolCallsJson || '[]'),
    modelId: m.modelId,
    createdAt: m.createdAt,
  }));

  let settingsPatch: Partial<AppSettings> | null = null;
  if (settingRows[0]?.valueJson) {
    try {
      settingsPatch = JSON.parse(settingRows[0].valueJson) as Partial<AppSettings>;
    } catch {
      settingsPatch = null;
    }
  }

  return {
    activities: completedActivities,
    activeActivity,
    savedPlaces: mappedPlaces,
    privacyZones: mappedZones,
    messages: mappedMessages,
    settingsPatch,
  };
}

export async function persistActivity(
  activity: ActivityRecord,
  trackerSnapshotJson?: string | null,
): Promise<void> {
  const db = safeDb();
  if (!db) return;

  await db
    .insert(activities)
    .values({
      id: activity.id,
      userId: activity.userId,
      title: activity.title,
      type: activity.type,
      status: activity.status,
      visibility: activity.visibility,
      startedAt: activity.startedAt,
      endedAt: activity.endedAt,
      distanceMeters: activity.distanceMeters,
      elapsedDurationMs: activity.elapsedDurationMs,
      movingDurationMs: activity.movingDurationMs,
      averageSpeedMps: activity.averageSpeedMps,
      maxSpeedMps: activity.maxSpeedMps,
      elevationGainMeters: activity.elevationGainMeters,
      elevationLossMeters: activity.elevationLossMeters,
      startLat: activity.startLat,
      startLng: activity.startLng,
      endLat: activity.endLat,
      endLng: activity.endLng,
      destinationId: activity.destinationId,
      arrivedAtDestination: activity.arrivedAtDestination,
      routePolyline: activity.routePolyline,
      trackerSnapshotJson: trackerSnapshotJson ?? null,
      notes: activity.notes,
      updatedAt: activity.updatedAt,
      deletedAt: activity.deletedAt,
      syncVersion: activity.syncVersion,
    })
    .onConflictDoUpdate({
      target: activities.id,
      set: {
        title: activity.title,
        status: activity.status,
        visibility: activity.visibility,
        endedAt: activity.endedAt,
        distanceMeters: activity.distanceMeters,
        elapsedDurationMs: activity.elapsedDurationMs,
        movingDurationMs: activity.movingDurationMs,
        averageSpeedMps: activity.averageSpeedMps,
        maxSpeedMps: activity.maxSpeedMps,
        elevationGainMeters: activity.elevationGainMeters,
        elevationLossMeters: activity.elevationLossMeters,
        endLat: activity.endLat,
        endLng: activity.endLng,
        arrivedAtDestination: activity.arrivedAtDestination,
        routePolyline: activity.routePolyline,
        trackerSnapshotJson: trackerSnapshotJson ?? null,
        notes: activity.notes,
        updatedAt: activity.updatedAt,
        deletedAt: activity.deletedAt,
        syncVersion: activity.syncVersion,
      },
    });

  if (activity.status === 'completed') {
    await enqueueSyncOutbox('activity', activity.id, 'upsert', activity);
  }
}

export async function persistActivityPoint(
  activityId: string,
  seq: number,
  sample: GpsSample,
  snapshotJson: string,
): Promise<void> {
  const db = safeDb();
  if (!db) return;

  await db.insert(activityPoints).values({
    id: `${activityId}_${seq}_${sample.timestamp}`,
    activityId,
    seq,
    latitude: sample.latitude,
    longitude: sample.longitude,
    altitude: sample.altitude,
    accuracy: sample.accuracy,
    speed: sample.speed,
    heading: sample.heading,
    recordedAt: sample.timestamp,
  });

  await db
    .update(activities)
    .set({
      trackerSnapshotJson: snapshotJson,
      endLat: sample.latitude,
      endLng: sample.longitude,
      updatedAt: sample.timestamp,
    })
    .where(eq(activities.id, activityId));
}

export async function persistSavedPlace(place: SavedPlace): Promise<void> {
  const db = safeDb();
  if (!db) return;

  await db
    .insert(savedPlaces)
    .values({
      id: place.id,
      userId: place.userId,
      name: place.name,
      label: place.label,
      latitude: place.latitude,
      longitude: place.longitude,
      address: place.address,
      notes: place.notes,
      createdAt: place.createdAt,
      updatedAt: place.updatedAt,
      deletedAt: place.deletedAt,
    })
    .onConflictDoUpdate({
      target: savedPlaces.id,
      set: {
        name: place.name,
        label: place.label,
        address: place.address,
        notes: place.notes,
        updatedAt: place.updatedAt,
        deletedAt: place.deletedAt,
      },
    });

  await enqueueSyncOutbox('saved_place', place.id, 'upsert', place);
}

export async function persistPrivacyZone(zone: PrivacyZone): Promise<void> {
  const db = safeDb();
  if (!db) return;

  await db
    .insert(privacyZones)
    .values({
      id: zone.id,
      userId: zone.userId,
      name: zone.name,
      centerLat: zone.centerLat,
      centerLng: zone.centerLng,
      radiusMeters: zone.radiusMeters,
      enabled: zone.enabled,
      createdAt: zone.createdAt,
      updatedAt: zone.updatedAt,
    })
    .onConflictDoUpdate({
      target: privacyZones.id,
      set: {
        name: zone.name,
        radiusMeters: zone.radiusMeters,
        enabled: zone.enabled,
        updatedAt: zone.updatedAt,
      },
    });

  await enqueueSyncOutbox('privacy_zone', zone.id, 'upsert', zone);
}

export async function persistMessage(msg: ChatMessage): Promise<void> {
  const db = safeDb();
  if (!db) return;

  const now = Date.now();
  await db
    .insert(conversations)
    .values({
      id: msg.conversationId,
      userId: null,
      title: 'KIP Companion',
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();

  await db
    .insert(messages)
    .values({
      id: msg.id,
      conversationId: msg.conversationId,
      role: msg.role,
      content: msg.content,
      toolCallsJson: JSON.stringify(msg.toolCallsUsed ?? []),
      modelId: msg.modelId,
      createdAt: msg.createdAt,
    })
    .onConflictDoNothing();
}

export async function persistSettings(settings: AppSettings): Promise<void> {
  const db = safeDb();
  if (!db) return;

  const now = Date.now();
  await db
    .insert(appSettings)
    .values({
      key: 'app_settings',
      valueJson: JSON.stringify(settings),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        valueJson: JSON.stringify(settings),
        updatedAt: now,
      },
    });
}

async function enqueueSyncOutbox(
  entityType: 'activity' | 'saved_place' | 'privacy_zone' | 'profile',
  entityId: string,
  operation: 'upsert' | 'delete',
  payload: unknown,
): Promise<void> {
  const db = safeDb();
  if (!db) return;

  const now = Date.now();
  const id = `sync_${entityType}_${entityId}_${now}`;
  await db.insert(syncOperations).values({
    id,
    idempotencyKey: `${entityType}-${entityId}-${now}`,
    entityType,
    entityId,
    operation,
    payloadJson: JSON.stringify(payload),
    status: 'pending',
    retryCount: 0,
    nextRetryAt: null,
    lastError: null,
    createdAt: now,
    updatedAt: now,
  });
}
