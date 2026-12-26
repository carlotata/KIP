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

function mapProfileToOsrm(profile: RoutingProfile): string {
  switch (profile) {
    case 'driving':
      return 'driving';
    case 'cycling':
      return 'bike';
    case 'walking':
    default:
      return 'foot';
  }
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

  return {
    id: `osrm_${Date.now()}`,
    profile,
    regionId,
    engine: 'valhalla-native',
    distanceMeters: Math.round(raw.distance),
    durationSeconds: Math.round(raw.duration),
    geometry,
    maneuvers,
    isAlternative: false,
    calculatedOffline: false,
    calculatedAt: Date.now(),
  };
}

/**
 * Fetches a real street-following route via OSRM when online.
 * Returns null cleanly when offline or if the server times out (5s),
 * allowing the caller to fall back to the local offline routing graph.
 */
export async function fetchRoadRoute(params: {
  origin: Coordinates;
  destination: Coordinates;
  waypoints?: Coordinates[];
  profile: RoutingProfile;
  regionId: string;
  signal?: AbortSignal;
}): Promise<RouteResult | null> {
  const { origin, destination, waypoints, profile, regionId, signal } = params;
  const osrmProfile = mapProfileToOsrm(profile);
  const allStops = [origin, ...(waypoints ?? []), destination];
  const coords = allStops.map((c) => `${c.longitude},${c.latitude}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/${osrmProfile}/${coords}?overview=full&geometries=geojson&steps=true`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  signal?.addEventListener('abort', () => controller.abort(), { once: true });

  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'KIP-Offline-Pathfinder/0.2',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as OsrmResponse;
    if (data.code !== 'Ok') return null;
    return parseOsrmRoute(data, profile, regionId);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
