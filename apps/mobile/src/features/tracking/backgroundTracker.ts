import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import type { ActivityType, GpsSample } from '@kip/shared-types';
import { GpsTrackProcessor, type SerializedTrackState } from '@kip/activity-core';
import {
  ensureBackgroundLocationPermission,
  ensureForegroundLocationPermission,
} from './locationPermissions';

export const KIP_BACKGROUND_LOCATION_TASK = 'KIP_BACKGROUND_GPS_TRACKING_TASK';

export interface TrackingPersistenceSink {
  onAcceptedSample(
    activityId: string,
    sample: GpsSample,
    snapshot: SerializedTrackState,
  ): Promise<void>;
}

interface ActiveTrackingContext {
  activityId: string;
  processor: GpsTrackProcessor;
  sink: TrackingPersistenceSink;
}

let activeContext: ActiveTrackingContext | null = null;
/** Used when the background task cannot run; GPS still records while the app is open. */
let foregroundWatch: Location.LocationSubscription | null = null;

function ingestLocation(loc: Location.LocationObject): void {
  if (!activeContext) return;
  const sample: GpsSample = {
    latitude: loc.coords.latitude,
    longitude: loc.coords.longitude,
    altitude: loc.coords.altitude ?? null,
    altitudeAccuracy: loc.coords.altitudeAccuracy ?? null,
    accuracy: loc.coords.accuracy ?? 999,
    speed: loc.coords.speed !== null && loc.coords.speed >= 0 ? loc.coords.speed : null,
    heading: loc.coords.heading !== null && loc.coords.heading >= 0 ? loc.coords.heading : null,
    timestamp: loc.timestamp,
  };

  const decision = activeContext.processor.ingest(sample);
  if (!decision.accepted) return;
  void activeContext.sink
    .onAcceptedSample(activeContext.activityId, sample, activeContext.processor.serialize())
    .catch(() => {
      // Persistence errors are retried on the next sample; never crash the GPS task.
    });
}

async function startForegroundWatch(): Promise<void> {
  if (foregroundWatch) return;
  foregroundWatch = await Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.BestForNavigation,
      timeInterval: 2000,
      distanceInterval: 3,
    },
    (loc) => ingestLocation(loc),
  );
}

function stopForegroundWatch(): void {
  foregroundWatch?.remove();
  foregroundWatch = null;
}

/**
 * Isolated background GPS task handler.
 * Never depends on AI, map rendering, or network availability; errors in non-tracking
 * subsystems cannot interrupt recording.
 */
if (!TaskManager.isTaskDefined(KIP_BACKGROUND_LOCATION_TASK)) {
  TaskManager.defineTask(KIP_BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
    if (error || !data || !activeContext) {
      return;
    }

    const { locations } = data as { locations: Location.LocationObject[] };
    for (const loc of locations) {
      ingestLocation(loc);
    }
  });
}

export interface LocationPermissionStatus {
  foregroundGranted: boolean;
  backgroundGranted: boolean;
  canAskAgain: boolean;
}

export async function requestLocationPermissions(
  requestBackground: boolean,
): Promise<LocationPermissionStatus> {
  // These helpers only show the OS prompt once; a granted permission is reused.
  const foregroundGranted = await ensureForegroundLocationPermission();
  if (!foregroundGranted) {
    return {
      foregroundGranted: false,
      backgroundGranted: false,
      canAskAgain: false,
    };
  }

  if (!requestBackground) {
    return {
      foregroundGranted: true,
      backgroundGranted: false,
      canAskAgain: false,
    };
  }

  const backgroundGranted = await ensureBackgroundLocationPermission();
  return {
    foregroundGranted: true,
    backgroundGranted,
    canAskAgain: false,
  };
}

export async function startBackgroundTrackingSession(params: {
  activityId: string;
  activityType: ActivityType;
  startedAt: number;
  restoredSnapshot?: SerializedTrackState;
  sink: TrackingPersistenceSink;
}): Promise<{ backgroundActive: boolean }> {
  const perms = await requestLocationPermissions(true);
  if (!perms.foregroundGranted) {
    throw new Error('Location permission is required to record GPS activities.');
  }

  // Clear any prior foreground watcher before registering the new session
  stopForegroundWatch();

  const processor = new GpsTrackProcessor(
    params.activityType,
    params.startedAt,
    {},
    params.restoredSnapshot,
  );

  activeContext = {
    activityId: params.activityId,
    processor,
    sink: params.sink,
  };

  if (perms.backgroundGranted) {
    try {
      const alreadyStarted = await Location.hasStartedLocationUpdatesAsync(
        KIP_BACKGROUND_LOCATION_TASK,
      );
      if (!alreadyStarted) {
        await Location.startLocationUpdatesAsync(KIP_BACKGROUND_LOCATION_TASK, {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 2000,
          distanceInterval: 3,
          deferredUpdatesInterval: 5000,
          showsBackgroundLocationIndicator: true,
          foregroundService: {
            notificationTitle: 'KIP is recording your journey',
            notificationBody: 'GPS tracking active offline. Tap to return to KIP.',
            notificationColor: '#0B6E4F',
          },
        });
      }
      return { backgroundActive: true };
    } catch {
      // Fall through to the foreground watcher, so the trip still tracks.
    }
  }

  // No background permission, or the background task failed to start. Track
  // automatically while the app is open, so distance never stays at zero.
  await startForegroundWatch();
  return { backgroundActive: false };
}

export async function stopBackgroundTrackingSession(): Promise<SerializedTrackState | null> {
  const snapshot = activeContext?.processor.serialize() ?? null;
  activeContext = null;
  stopForegroundWatch();

  const isRunning = await Location.hasStartedLocationUpdatesAsync(
    KIP_BACKGROUND_LOCATION_TASK,
  );
  if (isRunning) {
    await Location.stopLocationUpdatesAsync(KIP_BACKGROUND_LOCATION_TASK);
  }
  return snapshot;
}

export function getActiveTrackProcessor(): GpsTrackProcessor | null {
  return activeContext?.processor ?? null;
}
