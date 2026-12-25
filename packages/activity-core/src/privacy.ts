import type { Coordinates, PrivacyZone } from '@kip/shared-types';
import { haversineDistanceMeters } from './geo.js';

/**
 * Trims start and end points of a route that fall within any enabled PrivacyZone.
 * Protects user home/work locations before sharing activities socially.
 */
export function applyPrivacyZones(
  points: Coordinates[],
  zones: PrivacyZone[],
): Coordinates[] {
  const activeZones = zones.filter((z) => z.enabled && z.radiusMeters > 0);
  if (activeZones.length === 0 || points.length === 0) {
    return points.slice();
  }

  const isInsideAnyZone = (pt: Coordinates): boolean =>
    activeZones.some(
      (z) =>
        haversineDistanceMeters(pt, { latitude: z.centerLat, longitude: z.centerLng }) <=
        z.radiusMeters,
    );

  let startIdx = 0;
  while (startIdx < points.length && isInsideAnyZone(points[startIdx]!)) {
    startIdx += 1;
  }

  let endIdx = points.length - 1;
  while (endIdx >= startIdx && isInsideAnyZone(points[endIdx]!)) {
    endIdx -= 1;
  }

  if (startIdx > endIdx) {
    // Entire route was inside a privacy zone; redact all coordinates
    return [];
  }

  return points.slice(startIdx, endIdx + 1);
}
