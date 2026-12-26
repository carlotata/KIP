import { create } from 'zustand';
import type { Coordinates, OfflineRegion } from '@kip/shared-types';
import { useKipStore } from '../../store/useKipStore';
import { getMapPackName } from '../../config/mapStyle';
import { downloadLocalRadiusMapPack } from './mapPackDownloader';
import { createLocalAreaRegionDraft } from './localRadiusPack';
import { clearPendingMapPack, recordPendingMapPack } from './pendingPack';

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
  radiusKm: number | null;
  error: string | null;
  startDownload: (params: DownloadJobParams) => Promise<OfflineRegion | null>;
  resetDownloadJob: () => void;
}

/**
 * The job lives at module level, not inside a screen. A screen can unmount,
 * or the user can switch apps, and the MapLibre pack keeps downloading. When
 * it finishes, the region is saved to the store.
 */
let runningJob: Promise<OfflineRegion | null> | null = null;

export const useDownloadJob = create<DownloadJobState>((set) => ({
  status: 'idle',
  progressPct: 0,
  areaLabel: null,
  radiusKm: null,
  error: null,

  startDownload: (params) => {
    if (runningJob) return runningJob;

    set({
      status: 'downloading',
      progressPct: 3,
      areaLabel: params.label ?? params.areaName ?? null,
      radiusKm: params.radiusKm,
      error: null,
    });

    runningJob = (async () => {
      try {
        // Save a marker first. If Android kills the app during the download,
        // the next app start can finish saving the region.
        const draft = createLocalAreaRegionDraft({
          center: params.center,
          radiusKm: params.radiusKm,
          areaName: params.areaName ?? undefined,
          countryCode: params.countryCode ?? undefined,
        });
        await recordPendingMapPack({
          packName: getMapPackName(draft.id),
          regionId: draft.id,
          center: params.center,
          radiusKm: params.radiusKm,
          areaName: params.areaName ?? null,
          countryCode: params.countryCode ?? null,
          startedAt: Date.now(),
        });

        const result = await downloadLocalRadiusMapPack({
          center: params.center,
          radiusKm: params.radiusKm,
          areaName: params.areaName ?? undefined,
          countryCode: params.countryCode ?? undefined,
          onProgress: (pct) =>
            set({ progressPct: Math.max(1, Math.min(99, Math.round(pct))) }),
        });
        if (result.mapPackError) {
          throw new Error(result.mapPackError);
        }

        useKipStore.getState().upsertOfflineRegion(result.region, result.places);
        set({ status: 'done', progressPct: 100, error: null });
        return result.region;
      } catch (err) {
        set({
          status: 'error',
          error:
            err instanceof Error
              ? err.message
              : 'Map download failed. Check your connection and try again.',
        });
        return null;
      } finally {
        await clearPendingMapPack();
        runningJob = null;
      }
    })();

    return runningJob;
  },

  resetDownloadJob: () => {
    if (runningJob) return;
    set({
      status: 'idle',
      progressPct: 0,
      areaLabel: null,
      radiusKm: null,
      error: null,
    });
  },
}));
