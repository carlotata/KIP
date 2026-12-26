import type { Coordinates, RouteResult } from '@kip/shared-types';

const EARTH_RADIUS_M = 6371000;

export function haversineMeters(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface LiveNavProgress {
  remainingDistanceMeters: number;
  remainingDurationSeconds: number;
  activeInstruction: string;
  distanceToNextTurnMeters: number | null;
  offRouteDistanceMeters: number;
  arrived: boolean;
}

/**
 * Computes real-time remaining distance, ETA, arrival state, and the next
 * turn-by-turn maneuver purely on-device from the live GPS coordinate.
 */
export function computeLiveNavProgress(
  currentLocation: Coordinates | null,
  route: RouteResult,
  destinationName?: string | null,
): LiveNavProgress {
  const fallbackInstruction =
    route.maneuvers[0]?.instruction ??
    `Head toward ${destinationName ?? 'Destination'}`;

  if (!currentLocation || route.geometry.length < 2) {
    return {
      remainingDistanceMeters: route.distanceMeters,
      remainingDurationSeconds: route.durationSeconds,
      activeInstruction: fallbackInstruction,
      distanceToNextTurnMeters: route.maneuvers[0]?.distanceMeters ?? null,
      offRouteDistanceMeters: 0,
      arrived: false,
    };
  }

  const pts = route.geometry;
  const dest = pts[pts.length - 1]!;
  const directToDest = haversineMeters(currentLocation, dest);
  if (directToDest <= 35) {
    return {
      remainingDistanceMeters: 0,
      remainingDurationSeconds: 0,
      activeInstruction: `Arrived at ${destinationName ?? 'Destination'}`,
      distanceToNextTurnMeters: 0,
      offRouteDistanceMeters: 0,
      arrived: true,
    };
  }

  // Find closest vertex on the route polyline
  let closestIdx = 0;
  let closestDist = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (!pt) continue;
    const d = haversineMeters(currentLocation, pt);
    if (d < closestDist) {
      closestDist = d;
      closestIdx = i;
    }
  }

  // Sum remaining polyline distance from closestIdx to destination
  let remaining = closestDist;
  for (let i = closestIdx; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (a && b) remaining += haversineMeters(a, b);
  }

  const ratio =
    route.distanceMeters > 0
      ? Math.min(1.5, remaining / route.distanceMeters)
      : 1;
  const remainingDurationSeconds = Math.max(
    0,
    Math.round(route.durationSeconds * ratio),
  );

  // Advance to the next maneuver whose cumulative remaining distance is ahead of us
  const totalDist = Math.max(1, route.distanceMeters);
  const traveledMeters = Math.max(0, totalDist - remaining);

  let activeInstruction = fallbackInstruction;
  let distanceToNextTurnMeters: number | null = null;
  let cumulative = 0;

  for (let i = 0; i < route.maneuvers.length; i++) {
    const m = route.maneuvers[i];
    if (!m) continue;
    cumulative += m.distanceMeters;
    if (cumulative > traveledMeters + 20 || i === route.maneuvers.length - 1) {
      activeInstruction = m.instruction;
      distanceToNextTurnMeters = Math.max(0, Math.round(cumulative - traveledMeters));
      break;
    }
  }

  return {
    remainingDistanceMeters: Math.round(remaining),
    remainingDurationSeconds,
    activeInstruction,
    distanceToNextTurnMeters,
    offRouteDistanceMeters: Math.round(closestDist),
    arrived: false,
  };
}
