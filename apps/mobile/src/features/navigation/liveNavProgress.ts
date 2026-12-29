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

  // Project currentLocation onto the closest route segment (not just vertices)
  // so long straight road segments never report false off-route distances.
  let bestSegIdx = 0;
  let bestDistToSeg = Infinity;
  let bestProjectedPt: Coordinates = pts[0]!;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (!a || !b) continue;
    const cosLat = Math.cos(((a.latitude + b.latitude) / 2) * (Math.PI / 180));
    const ax = a.longitude * cosLat;
    const ay = a.latitude;
    const bx = b.longitude * cosLat;
    const by = b.latitude;
    const px = currentLocation.longitude * cosLat;
    const py = currentLocation.latitude;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t =
      lenSq > 0
        ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq))
        : 0;
    const proj: Coordinates = {
      latitude: a.latitude + t * (b.latitude - a.latitude),
      longitude: a.longitude + t * (b.longitude - a.longitude),
    };
    const d = haversineMeters(currentLocation, proj);
    if (d < bestDistToSeg) {
      bestDistToSeg = d;
      bestSegIdx = i;
      bestProjectedPt = proj;
    }
  }

  // Remaining distance from the projected point along the rest of the route
  let remaining = haversineMeters(bestProjectedPt, pts[bestSegIdx + 1]!);
  for (let i = bestSegIdx + 1; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (a && b) remaining += haversineMeters(a, b);
  }
  const closestDist = bestDistToSeg;

  // The short straight start/end legs join the real position to the road.
  // They are not roads, so the off-route check ignores them.
  const lastSegmentIndex = pts.length - 2;
  const onConnectorLeg =
    ((route.startConnectorMeters ?? 0) > 1 && bestSegIdx === 0) ||
    ((route.endConnectorMeters ?? 0) > 1 && bestSegIdx === lastSegmentIndex);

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
    offRouteDistanceMeters: onConnectorLeg ? 0 : Math.round(closestDist),
    arrived: false,
  };
}
