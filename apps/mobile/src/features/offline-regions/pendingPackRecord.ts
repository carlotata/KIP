import type { Coordinates } from '@kip/shared-types';

/** SQLite settings key for a download that was still running when the app closed. */
export const PENDING_MAP_PACK_KEY = 'pending_map_pack_v1';

export interface PendingMapPackJob {
  /** Native MapLibre pack name, for example `local_1_2_15km@ofm-positron-v1`. */
  packName: string;
  regionId: string;
  center: Coordinates;
  radiusKm: number;
  areaName: string | null;
  countryCode: string | null;
  startedAt: number;
}

/** Reads the saved marker. Returns null when it is missing or malformed. */
export function parsePendingMapPackJob(raw: string | null): PendingMapPackJob | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PendingMapPackJob>;
    const center = parsed.center;
    if (
      typeof parsed.packName !== 'string' ||
      parsed.packName.length === 0 ||
      typeof parsed.regionId !== 'string' ||
      typeof parsed.radiusKm !== 'number' ||
      !Number.isFinite(parsed.radiusKm) ||
      !center ||
      typeof center.latitude !== 'number' ||
      typeof center.longitude !== 'number' ||
      !Number.isFinite(center.latitude) ||
      !Number.isFinite(center.longitude)
    ) {
      return null;
    }

    return {
      packName: parsed.packName,
      regionId: parsed.regionId,
      center: { latitude: center.latitude, longitude: center.longitude },
      radiusKm: parsed.radiusKm,
      areaName: typeof parsed.areaName === 'string' ? parsed.areaName : null,
      countryCode: typeof parsed.countryCode === 'string' ? parsed.countryCode : null,
      startedAt: typeof parsed.startedAt === 'number' ? parsed.startedAt : 0,
    };
  } catch {
    return null;
  }
}
