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
} from './schema';

export interface HydratedKipData {
  activities: ActivityRecord[];
  activeActivity: ActivityRecord | null;
  savedPlaces: SavedPlace[];
  privacyZones: PrivacyZone[];
  messages: ChatMessage[];
  settingsPatch: Partial<AppSettings> | null;
  onboardingCompleted: boolean;
  legalAccepted: boolean;
  offlineRegionsJson: string | null;
  offlineDestinationsJson: string | null;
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
      .orderBy(desc(messages.createdAt))
      .limit(100),
    db.select().from(appSettings),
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

  const mappedMessages: ChatMessage[] = [...msgRows].reverse().map((m) => {
    let toolCallsUsed: ChatMessage['toolCallsUsed'] = [];
    try {
      const parsed = JSON.parse(m.toolCallsJson || '[]');
      if (Array.isArray(parsed)) toolCallsUsed = parsed as ChatMessage['toolCallsUsed'];
    } catch {
      toolCallsUsed = [];
    }
    return {
      id: m.id,
      conversationId: m.conversationId,
      role: m.role as ChatMessage['role'],
      content: m.content,
      toolCallsUsed,
      modelId: m.modelId,
      createdAt: m.createdAt,
    };
  });

  let settingsPatch: Partial<AppSettings> | null = null;
  const appSettingsRow = settingRows.find((r) => r.key === 'app_settings');
  if (appSettingsRow?.valueJson) {
    try {
      settingsPatch = JSON.parse(appSettingsRow.valueJson) as Partial<AppSettings>;
    } catch {
      settingsPatch = null;
    }
  }

  const onboardingRow = settingRows.find((r) => r.key === 'onboarding_completed');
  const onboardingCompleted = onboardingRow?.valueJson === 'true';
  const legalRow = settingRows.find((r) => r.key === 'legal_accepted_v1');
  const legalAccepted = legalRow?.valueJson === 'true';

  const regionsRow = settingRows.find((r) => r.key === 'offline_regions_v1');
  const destRow = settingRows.find((r) => r.key === 'offline_destinations_v1');

  return {
    activities: completedActivities,
    activeActivity,
    savedPlaces: mappedPlaces,
    privacyZones: mappedZones,
    messages: mappedMessages,
    settingsPatch,
    onboardingCompleted,
    legalAccepted,
    offlineRegionsJson: regionsRow?.valueJson ?? null,
    offlineDestinationsJson: destRow?.valueJson ?? null,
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
        ...(trackerSnapshotJson !== undefined ? { trackerSnapshotJson } : {}),
        notes: activity.notes,
        updatedAt: activity.updatedAt,
        deletedAt: activity.deletedAt,
        syncVersion: activity.syncVersion,
      },
    });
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

export async function readKeyValue(key: string): Promise<string | null> {
  const db = safeDb();
  if (!db) return null;

  const rows = await db.select().from(appSettings).where(eq(appSettings.key, key)).limit(1);
  return rows[0]?.valueJson ?? null;
}

export async function persistKeyValue(key: string, valueJson: string): Promise<void> {
  const db = safeDb();
  if (!db) return;

  const now = Date.now();
  await db
    .insert(appSettings)
    .values({
      key,
      valueJson,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        valueJson,
        updatedAt: now,
      },
    });
}

export async function softDeleteSavedPlace(placeId: string): Promise<void> {
  const db = safeDb();
  if (!db) return;
  const now = Date.now();
  await db
    .update(savedPlaces)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(savedPlaces.id, placeId));
}

export async function deletePrivacyZone(zoneId: string): Promise<void> {
  const db = safeDb();
  if (!db) return;
  await db.delete(privacyZones).where(eq(privacyZones.id, zoneId));
}

export async function softDeleteActivity(activityId: string): Promise<void> {
  const db = safeDb();
  if (!db) return;
  const now = Date.now();
  await db
    .update(activities)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(activities.id, activityId));
}

export async function clearAllMessagesInDb(): Promise<void> {
  const db = safeDb();
  if (!db) return;
  await db.delete(messages);
}
