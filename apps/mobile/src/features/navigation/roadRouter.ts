import type {
  Coordinates,
  RouteManeuver,
  RouteResult,
  RoutingProfile,
} from '@kip/shared-types';

interface OsrmStep {
  distance: number;
  duration: number;
  name?: string;
  maneuver?: {
    type?: string;
    modifier?: string;
    location?: [number, number]; // [lng, lat]
  };
}

interface OsrmRoute {
  distance: number;
  duration: number;
  geometry?: {
    coordinates?: Array<[number, number]>; // [lng, lat]
  };
  legs?: Array<{
    steps?: OsrmStep[];
  }>;
}

interface OsrmResponse {
  code?: string;
  routes?: OsrmRoute[];
}

function formatOsrmInstruction(step: OsrmStep): string {
  const type = step.maneuver?.type ?? 'continue';
  const mod = step.maneuver?.modifier;
  const road = step.name?.trim();
  const onRoad = road ? ` onto ${road}` : '';

  if (type === 'depart') return road ? `Head on ${road}` : 'Start route';
  if (type === 'arrive') return 'Arrive at destination';
  if (type === 'roundabout' || type === 'rotary') {
    return road ? `Enter roundabout and exit onto ${road}` : 'Enter roundabout';
  }
  if (mod) {
    const cleanMod = mod.replace(/_/g, ' ');
    return `Turn ${cleanMod}${onRoad}`;
  }
  return road ? `Continue on ${road}` : 'Continue straight';
}

function mapOsrmManeuverType(
  type?: string,
  modifier?: string,
): RouteManeuver['type'] {
  if (type === 'depart') return 'depart';
  if (type === 'arrive') return 'arrive';
  if (modifier === 'uturn') return 'u_turn';
  if (modifier === 'slight left') return 'turn_slight_left';
  if (modifier === 'sharp left') return 'turn_sharp_left';
  if (modifier?.includes('left')) return 'turn_left';
  if (modifier === 'slight right') return 'turn_slight_right';
  if (modifier === 'sharp right') return 'turn_sharp_right';
  if (modifier?.includes('right')) return 'turn_right';
  return 'continue';
}

/**
 * Parses an OSRM JSON response into a KIP RouteResult with real road geometry
 * and street-level turn-by-turn maneuvers.
 */
export function parseOsrmRoute(
  data: OsrmResponse,
  profile: RoutingProfile,
  regionId: string,
): RouteResult | null {
  const raw = data.routes?.[0];
  if (!raw || !raw.geometry?.coordinates || raw.geometry.coordinates.length < 2) {
    return null;
  }

  const geometry: Coordinates[] = raw.geometry.coordinates.map(([lng, lat]) => ({
    latitude: lat,
    longitude: lng,
  }));

  const steps = raw.legs?.flatMap((leg) => leg.steps ?? []) ?? [];
  const maneuvers: RouteManeuver[] = steps.map((step, idx) => {
    const loc = step.maneuver?.location;
    const fallbackCoord = geometry[Math.min(idx, geometry.length - 1)]!;
    return {
      index: idx,
      type: mapOsrmManeuverType(step.maneuver?.type, step.maneuver?.modifier),
      instruction: formatOsrmInstruction(step),
      streetName: step.name?.trim() || null,
      distanceMeters: Math.round(step.distance),
      durationSeconds: Math.round(step.duration),
      location: loc ? { latitude: loc[1], longitude: loc[0] } : fallbackCoord,
      bearingAfter: 0,
    };
  });

  // router.project-osrm.org public demo server only serves driving speeds even for /foot/ and /bike/,
  // so compute realistic travel-mode duration for walking (~4.9 km/h) and cycling (~15 km/h).
  const distanceMeters = Math.round(raw.distance);
  const durationSeconds =
    profile === 'walking'
      ? Math.max(60, Math.round(distanceMeters / 1.35))
      : profile === 'cycling'
        ? Math.max(60, Math.round(distanceMeters / 4.2))
        : Math.max(60, Math.round(raw.duration));

  return {
    id: `osrm_${Date.now()}`,
    profile,
    regionId,
    engine: 'valhalla-native',
    distanceMeters,
    durationSeconds,
    geometry,
    maneuvers,
    isAlternative: false,
    calculatedOffline: false,
    calculatedAt: Date.now(),
  };
}

// Route calculation is on-device only (see offline-regions/routing). KIP does not
// call a remote routing server, so origin and destination stay on the phone.
