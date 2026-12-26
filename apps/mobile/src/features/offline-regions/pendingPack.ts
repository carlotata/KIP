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

/**
 * Runs on app start. If a download was running when the app was killed, check
 * the native pack. A complete pack is saved as a ready region. A pack that is
 * missing or not complete is deleted, so the user can download again.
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
    await discardOfflinePack(job.packName);
    await clearPendingMapPack();
    return null;
  }

  useKipStore.getState().upsertOfflineRegion(result.region, result.places);
  await clearPendingMapPack();
  return result.region;
}
