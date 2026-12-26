import type { BoundingBox, Coordinates, Destination } from '@kip/shared-types';

export interface PlaceSearchResult {
  id: string;
  name: string;
  subtitle: string;
  coords: Coordinates;
  category: string;
  source: 'online' | 'offline_index' | 'saved';
}

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number]; // [lng, lat]
  };
  properties?: {
    osm_id?: number | string;
    name?: string;
    street?: string;
    housenumber?: string;
    city?: string;
    district?: string;
    state?: string;
    country?: string;
    osm_value?: string;
    osm_key?: string;
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

interface NominatimRow {
  place_id?: number | string;
  name?: string;
  display_name?: string;
  category?: string;
  type?: string;
  lat?: string;
  lon?: string;
}

/**
 * Formats a Photon GeoJSON feature into a clean PlaceSearchResult.
 */
export function parsePhotonFeature(
  feature: PhotonFeature,
  index: number,
): PlaceSearchResult | null {
  const coords = feature.geometry?.coordinates;
  if (!coords || coords.length < 2) return null;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const p = feature.properties ?? {};
  const streetPart = [p.housenumber, p.street].filter(Boolean).join(' ').trim();
  const primaryName =
    p.name?.trim() || streetPart || p.district?.trim() || p.city?.trim() || '';
  if (!primaryName) return null;

  const subtitleParts = [
    streetPart && streetPart !== primaryName ? streetPart : null,
    p.district && p.district !== primaryName ? p.district : null,
    p.city && p.city !== primaryName ? p.city : null,
    p.state && p.state !== p.city ? p.state : null,
    p.country ?? null,
  ].filter(Boolean);

  return {
    id: `photon_${p.osm_id ?? index}_${lat.toFixed(4)}_${lng.toFixed(4)}`,
    name: primaryName,
    subtitle: subtitleParts.join(', ') || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    coords: { latitude: lat, longitude: lng },
    category: p.osm_value || p.osm_key || 'place',
    source: 'online',
  };
}

/**
 * Searches real-world places/addresses using Photon (OSM) with Nominatim fallback.
 * Optionally constrains results to a bounding box (e.g., downloaded offline region).
 */
export async function searchPlacesOnline(params: {
  query: string;
  bbox?: BoundingBox;
  biasCenter?: Coordinates;
  limit?: number;
  signal?: AbortSignal;
}): Promise<PlaceSearchResult[]> {
  const q = params.query.trim();
  if (q.length < 2) return [];
  const limit = params.limit ?? 6;

  // 1. Try Photon (fast, supports lat/lon GPS bias).
  // Use lat/lon bias without hard bbox first if bbox returns 0, so partial landmark names always resolve.
  const tryPhoton = async (useBbox: boolean): Promise<PlaceSearchResult[]> => {
    const searchParams = new URLSearchParams({
      q,
      limit: String(limit),
    });
    if (useBbox && params.bbox) {
      const { minLng, minLat, maxLng, maxLat } = params.bbox;
      searchParams.set('bbox', `${minLng},${minLat},${maxLng},${maxLat}`);
    }
    if (params.biasCenter) {
      searchParams.set('lat', String(params.biasCenter.latitude));
      searchParams.set('lon', String(params.biasCenter.longitude));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    params.signal?.addEventListener('abort', () => controller.abort(), { once: true });

    try {
      const res = await fetch(
        `https://photon.komoot.io/api/?${searchParams.toString()}`,
        {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        },
      );
      if (res.ok) {
        const data = (await res.json()) as PhotonResponse;
        return (data.features ?? [])
          .map((f, idx) => parsePhotonFeature(f, idx))
          .filter((item): item is PlaceSearchResult => item !== null);
      }
    } catch {
      // Fall through
    } finally {
      clearTimeout(timer);
    }
    return [];
  };

  const photonBounded = await tryPhoton(true);
  if (photonBounded.length > 0) return photonBounded;
  if (params.signal?.aborted) return [];
  if (params.bbox && params.biasCenter) {
    const photonBiased = await tryPhoton(false);
    if (photonBiased.length > 0) return photonBiased;
  }
  if (params.signal?.aborted) return [];

  // 2. Fallback to Nominatim
  try {
    const nomParams = new URLSearchParams({
      format: 'jsonv2',
      q,
      limit: String(limit),
    });
    if (params.bbox) {
      const { minLng, minLat, maxLng, maxLat } = params.bbox;
      nomParams.set('viewbox', `${minLng},${maxLat},${maxLng},${minLat}`);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    params.signal?.addEventListener('abort', () => controller.abort(), { once: true });

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?${nomParams.toString()}`,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'KIP-Offline-Pathfinder/0.2',
          },
          signal: controller.signal,
        },
      );
      if (!res.ok) return [];
      const rows = (await res.json()) as NominatimRow[];
      const results: PlaceSearchResult[] = [];
      for (const row of rows) {
        const lat = Number(row.lat);
        const lng = Number(row.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const name =
          row.name?.trim() || row.display_name?.split(',')[0]?.trim() || '';
        if (!name) continue;
        results.push({
          id: `nom_${row.place_id ?? results.length}`,
          name,
          subtitle:
            row.display_name?.split(',').slice(1, 3).join(',').trim() ||
            `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          coords: { latitude: lat, longitude: lng },
          category: row.category ?? row.type ?? 'place',
          source: 'online',
        });
      }
      return results;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return [];
  }
}

interface OverpassElement {
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements?: OverpassElement[];
}

/**
 * Fetches named POIs inside a bounding box in a single Overpass API request
 * so the downloaded offline pack has rich searchable places without hitting
 * Nominatim's 1 req/sec rate limit.
 */
export async function fetchOverpassPlacesInBbox(
  regionId: string,
  bbox: BoundingBox,
  areaLabel: string,
  signal?: AbortSignal,
): Promise<Destination[]> {
  if (signal?.aborted) return [];
  const south = bbox.minLat.toFixed(5);
  const west = bbox.minLng.toFixed(5);
  const north = bbox.maxLat.toFixed(5);
  const east = bbox.maxLng.toFixed(5);

  const query = `[out:json][timeout:12];(
    node["name"]["amenity"](${south},${west},${north},${east});
    node["name"]["shop"](${south},${west},${north},${east});
    node["name"]["tourism"](${south},${west},${north},${east});
    node["name"]["leisure"](${south},${west},${north},${east});
    node["name"]["place"](${south},${west},${north},${east});
    way["name"]["shop"~"mall|supermarket|department_store|convenience"](${south},${west},${north},${east});
    way["name"]["amenity"~"hospital|clinic|pharmacy|fuel|restaurant|cafe|fast_food|bank|marketplace|school|university"](${south},${west},${north},${east});
    way["name"]["leisure"="park"](${south},${west},${north},${east});
  );out center 250;`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 11_000);
  signal?.addEventListener('abort', () => controller.abort(), { once: true });

  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        'User-Agent': 'KIP-Offline-Pathfinder/0.2',
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as OverpassResponse;
    const seen = new Set<string>();
    const results: Destination[] = [];
    const now = Date.now();

    for (const el of data.elements ?? []) {
      const lat = el.lat ?? el.center?.lat;
      const lng = el.lon ?? el.center?.lon;
      const name = el.tags?.name?.trim();
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const category =
        el.tags?.amenity ||
        el.tags?.shop ||
        el.tags?.tourism ||
        el.tags?.leisure ||
        el.tags?.place ||
        'place';
      const street = [el.tags?.['addr:housenumber'], el.tags?.['addr:street']]
        .filter(Boolean)
        .join(' ');
      const address = street || el.tags?.['addr:city'] || areaLabel;

      results.push({
        id: `poi_${regionId}_${el.id}`,
        name,
        category,
        address,
        latitude: lat!,
        longitude: lng!,
        regionId,
        source: 'offline_index',
        availableOffline: true,
        createdAt: now,
      });
    }
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
