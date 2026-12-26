import type { OfflinePackStatus } from '@maplibre/maplibre-react-native';

/**
 * MapLibre native offline pack states:
 * - Android (MLRNOfflineModule.java): Inactive = 0, Active = 1, Complete = 2
 * - iOS (MLNOfflinePackState): Inactive = 1, Active = 2, Complete = 3, Invalid = 4
 *
 * Because state 2 is Complete on Android (always paired with percentage === 100)
 * and Active on iOS, we accept state === 3 OR (state === 2 && percentage >= 100).
 */
export const OFFLINE_PACK_STATE_COMPLETE_ANDROID = 2;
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
  const isCompleteState =
    status.state === OFFLINE_PACK_STATE_COMPLETE ||
    (status.state === OFFLINE_PACK_STATE_COMPLETE_ANDROID &&
      (status.percentage ?? 0) >= 100);
  return (
    isCompleteState &&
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
