import type { BoundingBox, Coordinates, Destination } from '@kip/shared-types';

export interface PlaceSearchResult {
  id: string;
  name: string;
  subtitle: string;
  coords: Coordinates;
  category: string;
  source: 'online' | 'offline_index' | 'saved';
}

const ABBREVIATION_MAP: Record<string, string> = {
  st: 'street',
  ave: 'avenue',
  blvd: 'boulevard',
  rd: 'road',
  dr: 'drive',
  ln: 'lane',
  hwy: 'highway',
  brgy: 'barangay',
  bldg: 'building',
  mt: 'mount',
  ctr: 'center',
  sq: 'square',
};

function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => ABBREVIATION_MAP[tok] ?? tok)
    .join(' ');
}

function quickDistanceKm(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

/**
 * Builds an outbound Google Maps URL that drops a pin at the given coordinates.
 */
export function buildGoogleMapsUrl(coords: Coordinates): string {
  return `https://www.google.com/maps/search/?api=1&query=${coords.latitude.toFixed(6)},${coords.longitude.toFixed(6)}`;
}

/**
 * Extracts pin coordinates and optional place name from a Google Maps HTML page
 * when a short link (maps.app.goo.gl) redirects to a URL without @lat,lng.
 */
export function extractGoogleMapsCoordsFromHtml(
  html: string,
  resolvedUrl?: string,
): { coords: Coordinates; name: string | null } | null {
  const validate = (latStr: string, lngStr: string): Coordinates | null => {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return null;
    }
    return { latitude: Number(lat.toFixed(5)), longitude: Number(lng.toFixed(5)) };
  };

  let extractedName: string | null = null;
  if (resolvedUrl) {
    const placeMatch = resolvedUrl.match(/\/maps\/place\/([^/@?]+)/i);
    if (placeMatch?.[1]) {
      try {
        extractedName =
          decodeURIComponent(placeMatch[1].replace(/\+/g, ' '))
            .replace(/^[A-Z0-9]{4,8}\+[A-Z0-9]{2,3}\s+/i, '')
            .trim() || null;
      } catch {
        extractedName = placeMatch[1].replace(/\+/g, ' ').trim() || null;
      }
    }
  }

  const patterns = [
    /center=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /\[null,null,(-?\d+\.\d+),(-?\d+\.\d+)\]/,
  ];

  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1] && m[2]) {
      const coords = validate(m[1], m[2]);
      if (coords) return { coords, name: extractedName };
    }
  }

  return null;
}

/**
 * Token- and abbreviation-aware offline place matcher so queries like
 * "sm cebu" or "osmena blvd" match "SM City Cebu" and "Osmeña Boulevard".
 */
export function matchesOfflinePlaceQuery(
  name: string,
  subtitle: string,
  query: string,
): boolean {
  const normQuery = normalizeSearchText(query);
  if (!normQuery) return true;
  const tokens = normQuery.split(' ');
  const haystack = normalizeSearchText(`${name} ${subtitle}`);
  return tokens.every((tok) => haystack.includes(tok));
}

/**
 * Deduplicates merged Photon + Nominatim results and re-ranks them by text
 * relevance plus proximity to the user's location.
 */
export function rankAndDedupePlaceResults(
  results: PlaceSearchResult[],
  query: string,
  biasCenter?: Coordinates,
  limit = 6,
): PlaceSearchResult[] {
  const normQuery = normalizeSearchText(query);
  const queryTokens = normQuery ? normQuery.split(' ') : [];

  const deduped: PlaceSearchResult[] = [];
  for (const item of results) {
    const normName = normalizeSearchText(item.name);
    const isDup = deduped.some((existing) => {
      const sameCoord =
        Math.abs(existing.coords.latitude - item.coords.latitude) < 0.0002 &&
        Math.abs(existing.coords.longitude - item.coords.longitude) < 0.0002;
      if (sameCoord) return true;
      const sameName = normalizeSearchText(existing.name) === normName;
      return sameName && quickDistanceKm(existing.coords, item.coords) < 0.15;
    });
    if (!isDup) {
      deduped.push(item);
    }
  }

  const scored = deduped.map((item) => {
    const normName = normalizeSearchText(item.name);
    const normFull = normalizeSearchText(`${item.name} ${item.subtitle}`);
    let score = 0;

    if (normQuery) {
      if (normName === normQuery) score += 100;
      else if (normName.startsWith(normQuery)) score += 65;
      else if (queryTokens.length > 0 && queryTokens.every((t) => normName.includes(t))) score += 50;
      else if (normName.includes(normQuery)) score += 35;
      else if (queryTokens.length > 0 && queryTokens.every((t) => normFull.includes(t))) score += 25;
    }

    const distKm = biasCenter ? quickDistanceKm(biasCenter, item.coords) : Infinity;
    if (biasCenter) {
      if (distKm <= 2) score += 35;
      else if (distKm <= 10) score += 25;
      else if (distKm <= 50) score += 12;
      else if (distKm <= 200) score += 2;
      else score -= 25;
    }

    return { item, score, distKm };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.distKm - b.distKm;
  });

  return scored.slice(0, limit).map((s) => s.item);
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
 * Searches real-world places/addresses by querying Photon (OSM) and Nominatim
 * in parallel, then merging, deduplicating, and re-ranking by text relevance
 * and proximity to the user's location.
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
      searchParams.set('location_bias_scale', '0.5');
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

  const tryNominatim = async (): Promise<PlaceSearchResult[]> => {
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
  };

  const [photonBounded, nominatimHits] = await Promise.all([
    tryPhoton(true),
    tryNominatim(),
  ]);
  if (params.signal?.aborted) return [];

  const combined = [...photonBounded, ...nominatimHits];

  // If bounded search yielded fewer than 2 hits, also run an unbounded biased Photon query
  if (combined.length < 2 && params.bbox && params.biasCenter) {
    const photonBiased = await tryPhoton(false);
    if (params.signal?.aborted) return [];
    combined.push(...photonBiased);
  }

  return rankAndDedupePlaceResults(combined, q, params.biasCenter, limit);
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
