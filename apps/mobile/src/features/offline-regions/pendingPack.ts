import MapLibreGL from '@maplibre/maplibre-react-native';
import type { OfflineRegion } from '@kip/shared-types';
import { persistKeyValue, readKeyValue } from '../../database/repository';
import { useKipStore } from '../../store/useKipStore';
import { discardOfflinePack, finishPendingMapPack } from './mapPackDownloader';
import {
  PENDING_MAP_PACK_KEY,
  parsePendingMapPackJob,
  type PendingMapPackJob,
} from './pendingPackRecord';

/** Saves the marker before the native pack starts, so a killed app can resume. */
export async function recordPendingMapPack(job: PendingMapPackJob): Promise<void> {
  await persistKeyValue(PENDING_MAP_PACK_KEY, JSON.stringify(job)).catch(() => {});
}

/** Removes the marker after the region is saved, or after a clean failure. */
export async function clearPendingMapPack(): Promise<void> {
  await persistKeyValue(PENDING_MAP_PACK_KEY, '').catch(() => {});
}

/** Reads the saved download marker, if a map download was left unfinished. */
export async function readPendingMapPackJob(): Promise<PendingMapPackJob | null> {
  const raw = await readKeyValue(PENDING_MAP_PACK_KEY).catch(() => null);
  return parsePendingMapPackJob(raw);
}

/**
 * Runs on app start. If a download was running when the app was killed, check
 * the native pack. A complete pack is saved as a ready region. An incomplete
 * pack keeps its marker, so the caller can restart the download with the same
 * center and radius. A missing pack clears the marker.
 */
export async function recoverPendingMapPack(): Promise<OfflineRegion | null> {
  const raw = await readKeyValue(PENDING_MAP_PACK_KEY).catch(() => null);
  const job = parsePendingMapPackJob(raw);
  if (!job) {
    if (raw) await clearPendingMapPack();
    return null;
  }

  const result = await finishPendingMapPack(job).catch(() => null);
  if (!result) {
    // Keep an existing partial pack marker so the download can restart.
    const manager = MapLibreGL.offlineManager;
    const pack = manager?.getPack
      ? await manager.getPack(job.packName).catch(() => null)
      : null;
    if (!pack) {
      await clearPendingMapPack();
    }
    return null;
  }

  useKipStore.getState().upsertOfflineRegion(result.region, result.places);
  await clearPendingMapPack();
  return result.region;
}

/** Deletes a pending pack and its marker (used when the user cancels). */
export async function discardPendingMapPack(job: PendingMapPackJob): Promise<void> {
  await discardOfflinePack(job.packName);
  await clearPendingMapPack();
}
