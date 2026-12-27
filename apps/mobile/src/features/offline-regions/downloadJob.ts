import { create } from 'zustand';
import MapLibreGL from '@maplibre/maplibre-react-native';
import type { Coordinates, OfflineRegion } from '@kip/shared-types';
import { useKipStore } from '../../store/useKipStore';
import { getMapPackName } from '../../config/mapStyle';
import {
  discardOfflinePack,
  downloadLocalRadiusMapPack,
  finishPendingMapPack,
} from './mapPackDownloader';
import { createLocalAreaRegionDraft } from './localRadiusPack';
import {
  clearPendingMapPack,
  readPendingMapPackJob,
  recordPendingMapPack,
} from './pendingPack';
import { isOfflinePackComplete } from './mapPackStatus';
import {
  notifyMapDownloadFailed,
  notifyMapDownloadReady,
} from '../../services/notifications';

export type DownloadJobStatus = 'idle' | 'downloading' | 'done' | 'error';

export interface DownloadJobParams {
  center: Coordinates;
  radiusKm: number;
  areaName?: string | null;
  countryCode?: string | null;
  /** Short name for the progress tile, for example "Cebu, PH · 15 km". */
  label?: string | null;
}

interface DownloadJobState {
  status: DownloadJobStatus;
  progressPct: number;
  areaLabel: string | null;
  error: string | null;
  /** Short hint shown while the download makes no progress. */
  notice: string | null;
  /** True between the cancel tap and the job settling. */
  cancelling: boolean;
  startDownload: (params: DownloadJobParams) => Promise<OfflineRegion | null>;
  cancelDownload: () => Promise<void>;
  resetDownloadJob: () => void;
}

/**
 * The job lives at module level, not inside a screen. A screen can unmount,
 * or the user can switch apps, and the MapLibre pack keeps downloading. When
 * it finishes, the region is saved to the store.
 */
let runningJob: Promise<OfflineRegion | null> | null = null;
let runningPackName: string | null = null;
let runningAbort: AbortController | null = null;
let cancelRequested = false;
let reconcileInFlight = false;

/** After this much time with no progress, the tile says why it may look stuck. */
const SLOW_NOTICE_MS = 45_000;
const SLOW_NOTICE_TEXT =
  'Still working. A slow connection can hold the last tiles. You can cancel and try a smaller radius.';

export const useDownloadJob = create<DownloadJobState>((set) => ({
  status: 'idle',
  progressPct: 0,
  areaLabel: null,
  error: null,
  notice: null,
  cancelling: false,

  startDownload: (params) => {
    if (runningJob) return runningJob;

    set({
      status: 'downloading',
      progressPct: 3,
      areaLabel: params.label ?? params.areaName ?? null,
      error: null,
      notice: null,
      cancelling: false,
    });

    cancelRequested = false;
    reconcileInFlight = false;
    const abort = new AbortController();
    runningAbort = abort;

    // Warn when nothing moves for a while, so the user knows KIP is still
    // waiting on the network and can cancel instead of guessing.
    let noticeTimer: ReturnType<typeof setTimeout> | null = null;
    const armSlowNotice = () => {
      if (noticeTimer) clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => set({ notice: SLOW_NOTICE_TEXT }), SLOW_NOTICE_MS);
    };
    armSlowNotice();

    runningJob = (async () => {
      try {
        // Save a marker first. If Android kills the app during the download,
        // the next app start can finish or restart it.
        const draft = createLocalAreaRegionDraft({
          center: params.center,
          radiusKm: params.radiusKm,
          areaName: params.areaName ?? undefined,
          countryCode: params.countryCode ?? undefined,
        });
        runningPackName = getMapPackName(draft.id);
        await recordPendingMapPack({
          packName: runningPackName,
          center: params.center,
          radiusKm: params.radiusKm,
          areaName: params.areaName ?? null,
          countryCode: params.countryCode ?? null,
        });

        const result = await downloadLocalRadiusMapPack({
          center: params.center,
          radiusKm: params.radiusKm,
          areaName: params.areaName ?? undefined,
          countryCode: params.countryCode ?? undefined,
          signal: abort.signal,
          onProgress: (pct) => {
            if (noticeTimer) clearTimeout(noticeTimer);
            armSlowNotice();
            set({
              progressPct: Math.max(1, Math.min(99, Math.round(pct))),
              notice: null,
            });
          },
        });
        if (result.mapPackError) {
          throw new Error(result.mapPackError);
        }

        // Cancel landed just as the pack finished. Honour the cancel and drop
        // the pack, so the region is not saved as ready without tiles.
        if (cancelRequested) {
          if (runningPackName) await discardOfflinePack(runningPackName);
          set({
            status: 'idle',
            progressPct: 0,
            error: null,
            notice: null,
            cancelling: false,
          });
          return null;
        }

        useKipStore.getState().upsertOfflineRegion(result.region, result.places);
        // The pack can finish while a cancel is in flight, so clear the flag.
        set({
          status: 'done',
          progressPct: 100,
          error: null,
          notice: null,
          cancelling: false,
        });
        void notifyMapDownloadReady(result.region.name).catch(() => {});
        return result.region;
      } catch (err) {
        if (cancelRequested) {
          // A cancelled download is not an error. The user can retry now.
          set({
            status: 'idle',
            progressPct: 0,
            error: null,
            notice: null,
            cancelling: false,
          });
          return null;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Map download failed. Check your connection and try again.';
        set({
          status: 'error',
          cancelling: false,
          notice: null,
          error: message,
        });
        void notifyMapDownloadFailed(
          params.areaName ?? params.label ?? 'Offline map',
          message,
        ).catch(() => {});
        return null;
      } finally {
        if (noticeTimer) clearTimeout(noticeTimer);
        await clearPendingMapPack();
        runningJob = null;
        runningPackName = null;
        runningAbort = null;
        cancelRequested = false;
        reconcileInFlight = false;
      }
    })();

    return runningJob;
  },

  cancelDownload: async () => {
    if (!runningJob) return;
    cancelRequested = true;
    set({ cancelling: true, notice: null });
    runningAbort?.abort();

    // Stop the native download and drop its partial data, so a retry is clean.
    if (runningPackName) {
      await discardOfflinePack(runningPackName);
    }
  },

  resetDownloadJob: () => {
    if (runningJob) return;
    set({
      status: 'idle',
      progressPct: 0,
      areaLabel: null,
      error: null,
      notice: null,
      cancelling: false,
    });
  },
}));

/**
 * Runs when the app returns to the foreground. While the app is in the
 * background, Android can pause the JS thread. The native MapLibre pack keeps
 * downloading. If the pack is complete but the JS callback was paused, KIP
 * saves the finished region here.
 */
export async function reconcileRunningDownload(): Promise<void> {
  if (!runningJob || !runningPackName || cancelRequested || reconcileInFlight) return;
  reconcileInFlight = true;
  try {
    const job = await readPendingMapPackJob();
    if (!job) return;
    const manager = MapLibreGL.offlineManager;
    const pack = manager?.getPack
      ? await manager.getPack(job.packName).catch(() => null)
      : null;
    if (!pack) return;
    const status = await pack.status().catch(() => null);
    if (!isOfflinePackComplete(status)) return;

    const result = await finishPendingMapPack(job).catch(() => null);
    if (!result || cancelRequested) return;

    useKipStore.getState().upsertOfflineRegion(result.region, result.places);
    await clearPendingMapPack();
    useDownloadJob.setState({
      status: 'done',
      progressPct: 100,
      error: null,
      notice: null,
      cancelling: false,
    });
    void notifyMapDownloadReady(result.region.name).catch(() => {});
  } catch {
    // The normal download promise still finishes the job.
  } finally {
    reconcileInFlight = false;
  }
}

/**
 * Runs on app start. If a map download was interrupted when the app closed,
 * KIP starts the same download again with the saved center and radius.
 */
export async function resumePendingDownloadIfAny(): Promise<void> {
  if (runningJob) return;
  const job = await readPendingMapPackJob().catch(() => null);
  if (!job) return;
  const label = `${job.areaName ?? 'Local area'} · ${job.radiusKm} km`;
  void useDownloadJob.getState().startDownload({
    center: job.center,
    radiusKm: job.radiusKm,
    areaName: job.areaName,
    countryCode: job.countryCode,
    label,
  });
}
