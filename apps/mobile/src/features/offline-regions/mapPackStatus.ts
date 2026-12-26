import type { OfflinePackStatus } from '@maplibre/maplibre-react-native';

/**
 * MapLibre native offline pack states (OfflinePackState).
 * Active is 2, so a percentage of 100 or state 2 is NOT completion.
 */
export const OFFLINE_PACK_STATE_COMPLETE = 3;
export const OFFLINE_PACK_STATE_INVALID = 4;

export type OfflinePackProgress = Pick<
  OfflinePackStatus,
  | 'state'
  | 'percentage'
  | 'completedResourceCount'
  | 'completedResourceSize'
  | 'completedTileCount'
  | 'completedTileSize'
  | 'requiredResourceCount'
>;

/**
 * True only when MapLibre reports the pack as Complete and every required
 * resource is present. A pack that was created but never downloaded stays false.
 */
export function isOfflinePackComplete(
  status: OfflinePackProgress | null | undefined,
): boolean {
  if (!status) return false;
  return (
    status.state === OFFLINE_PACK_STATE_COMPLETE &&
    status.requiredResourceCount > 0 &&
    status.completedResourceCount >= status.requiredResourceCount
  );
}

/** Verified on-disk size of a finished pack, in bytes. */
export function offlinePackDownloadedBytes(
  status: OfflinePackProgress | null | undefined,
): number {
  if (!status) return 0;
  return status.completedTileSize || status.completedResourceSize || 0;
}
