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

function typoAllowance(token: string): number {
  if (token.length < 4) return 0;
  if (token.length <= 6) return 1;
  return 2;
}

/** Levenshtein distance, capped at max + 1 so long words stay cheap. */
function boundedEditDistance(a: string, b: string, max: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = new Array<number>(b.length + 1);
  let curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    let rowMin = curr[0]!;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
      rowMin = Math.min(rowMin, curr[j]!);
    }
    if (rowMin > max) return max + 1;
    [prev, curr] = [curr, prev];
  }
  return prev[b.length]!;
}

function queryTokenMatches(tok: string, hayTokens: string[], hayText: string): boolean {
  if (hayText.includes(tok)) return true;
  const max = typoAllowance(tok);
  if (max === 0) return false;
  return hayTokens.some((h) => {
    // A typo match must start with the same letter so short words like "park"
    // do not match unrelated words like "mark".
    if (h.length < 3 || h[0] !== tok[0]) return false;
    if (boundedEditDistance(tok, h, max) <= max) return true;
    return h.length > tok.length && boundedEditDistance(tok, h.slice(0, tok.length), max) <= max;
  });
}

function textMatchesQuery(normText: string, queryTokens: string[]): boolean {
  const tokens = normText.split(' ');
  return queryTokens.every((tok) => queryTokenMatches(tok, tokens, normText));
}

/**
 * Token-, abbreviation-, alias- and typo-aware offline place matcher so queries
 * like "sm cebu", "osmena blvd" or "osmenia boulevard" match "SM City Cebu"
 * and "Osmeña Boulevard".
 */
export function matchesOfflinePlaceQuery(
  name: string,
  subtitle: string,
  query: string,
  altNames: string[] = [],
): boolean {
  const normQuery = normalizeSearchText(query);
  if (!normQuery) return true;
  const tokens = normQuery.split(' ');
  return textMatchesQuery(normalizeSearchText([name, subtitle, ...altNames].join(' ')), tokens);
}

function textRelevanceScore(
  normName: string,
  normFull: string,
  normQuery: string,
  queryTokens: string[],
): number {
  if (!normQuery) return 0;
  if (normName === normQuery) return 100;
  if (normName.startsWith(normQuery)) return 65;
  if (queryTokens.every((t) => normName.includes(t))) return 50;
  if (normName.includes(normQuery)) return 35;
  if (queryTokens.every((t) => normFull.includes(t))) return 25;
  if (textMatchesQuery(normName, queryTokens)) return 40;
  if (textMatchesQuery(normFull, queryTokens)) return 20;
  return 0;
}

function distanceBonus(distKm: number): number {
  if (distKm <= 2) return 35;
  if (distKm <= 10) return 25;
  if (distKm <= 50) return 12;
  if (distKm <= 200) return 2;
  return -25;
}

export interface OfflineMatchCandidate {
  name: string;
  subtitle?: string | null;
  coords: Coordinates;
  altNames?: string[];
}

/**
 * Filters offline places with the typo- and alias-aware matcher, then ranks by
 * text relevance first and distance second. An empty query ranks by distance.
 */
export function rankOfflinePlaceMatches<T extends OfflineMatchCandidate>(
  items: T[],
  query: string,
  biasCenter?: Coordinates,
  limit?: number,
): T[] {
  const normQuery = normalizeSearchText(query);
  const queryTokens = normQuery ? normQuery.split(' ') : [];
  const scored: Array<{ item: T; score: number; distKm: number }> = [];

  for (const item of items) {
    // Normalize each place once per query instead of once per scoring step.
    const normName = normalizeSearchText(item.name);
    const subtitle = item.subtitle ?? '';
    const normFull = subtitle ? normalizeSearchText(`${item.name} ${subtitle}`) : normName;
    let score = 0;

    if (normQuery) {
      const altTexts = (item.altNames ?? []).map(normalizeSearchText).filter(Boolean);
      const matches = [normFull, ...altTexts].some((text) => textMatchesQuery(text, queryTokens));
      if (!matches) continue;
      score = textRelevanceScore(normName, normFull, normQuery, queryTokens);
      for (const alt of altTexts) {
        score = Math.max(
          score,
          Math.round(textRelevanceScore(alt, alt, normQuery, queryTokens) * 0.9),
        );
      }
    }

    const distKm = biasCenter ? quickDistanceKm(biasCenter, item.coords) : Infinity;
    if (biasCenter) score += distanceBonus(distKm);
    scored.push({ item, score, distKm });
  }

  scored.sort((a, b) => b.score - a.score || a.distKm - b.distKm);

  return (limit ? scored.slice(0, limit) : scored).map((s) => s.item);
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

    if (normQuery && queryTokens.length > 0) {
      score = textRelevanceScore(normName, normFull, normQuery, queryTokens);
    }

    const distKm = biasCenter ? quickDistanceKm(biasCenter, item.coords) : Infinity;
    if (biasCenter) score += distanceBonus(distKm);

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

const OVERPASS_PLACE_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

/** Maximum places requested for one downloaded pack. */
export const OVERPASS_PLACE_LIMIT = 1500;

/** Total time budget for the Overpass place lookup, shared by all mirrors. */
const OVERPASS_PLACE_TIMEOUT_MS = 20_000;

/** OSM tags that hold alternate or former names for a place. */
const ALT_NAME_TAGS = [
  'alt_name',
  'old_name',
  'short_name',
  'official_name',
  'loc_name',
  'brand',
  'name:en',
];

const CATEGORY_TAGS = [
  'amenity',
  'shop',
  'tourism',
  'leisure',
  'place',
  'historic',
  'healthcare',
  'office',
  'craft',
  'railway',
  'public_transport',
  'natural',
  'highway',
  'building',
];

/**
 * Builds the Overpass query for the searchable places of one offline pack.
 * Covers nodes, ways and relations so malls, hospitals and parks that are
 * mapped as areas are included too.
 */
export function buildOverpassPlacesQuery(bbox: BoundingBox): string {
  const south = bbox.minLat.toFixed(5);
  const west = bbox.minLng.toFixed(5);
  const north = bbox.maxLat.toFixed(5);
  const east = bbox.maxLng.toFixed(5);
  const box = `(${south},${west},${north},${east})`;
  return `[out:json][timeout:18];(
    nwr["name"]["amenity"]${box};
    nwr["name"]["shop"]${box};
    nwr["name"]["tourism"]${box};
    nwr["name"]["leisure"]${box};
    nwr["name"]["place"]${box};
    nwr["name"]["historic"]${box};
    nwr["name"]["healthcare"]${box};
    nwr["name"]["office"]${box};
    nwr["name"]["craft"]${box};
    nwr["name"]["natural"~"^(peak|beach|bay|cape|island|mountain_range|water|glacier)$"]${box};
    nwr["name"]["railway"~"^(station|halt|tram_stop)$"]${box};
    nwr["name"]["highway"="bus_stop"]${box};
    nwr["name"]["public_transport"="station"]${box};
    nwr["name"]["building"~"^(hotel|commercial|retail|civic|transportation|public|school|university|college|hospital)$"]${box};
  );out center ${OVERPASS_PLACE_LIMIT};`;
}

/**
 * Turns Overpass elements into offline Destination rows. Keeps alternate and
 * former names and merges duplicates that share the same name.
 */
export function parseOverpassPlaces(
  elements: OverpassElement[],
  regionId: string,
  areaLabel: string,
): Destination[] {
  // Same name and same ~100 m cell counts as a duplicate. Same-named places in
  // other towns stay separate.
  const byKey = new Map<string, Destination>();
  const now = Date.now();

  for (const el of elements) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const name = el.tags?.name?.trim();
    if (!name || lat === undefined || lng === undefined) continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const altNames: string[] = [];
    for (const tag of ALT_NAME_TAGS) {
      const raw = el.tags?.[tag];
      if (!raw) continue;
      for (const part of raw.split(';')) {
        const alt = part.trim();
        if (!alt || alt.toLowerCase() === name.toLowerCase()) continue;
        if (!altNames.some((existing) => existing.toLowerCase() === alt.toLowerCase())) {
          altNames.push(alt);
        }
      }
    }

    const key = `${name.toLowerCase()}|${lat.toFixed(3)},${lng.toFixed(3)}`;
    const existing = byKey.get(key);
    if (existing) {
      for (const alt of altNames) {
        const list = (existing.altNames ??= []);
        if (!list.some((a) => a.toLowerCase() === alt.toLowerCase())) {
          list.push(alt);
        }
      }
      continue;
    }

    const category =
      CATEGORY_TAGS.map((tag) => el.tags?.[tag]).find(Boolean) ?? 'place';
    const street = [el.tags?.['addr:housenumber'], el.tags?.['addr:street']]
      .filter(Boolean)
      .join(' ');
    const address = street || el.tags?.['addr:city'] || areaLabel;

    const place: Destination = {
      id: `poi_${regionId}_${el.id}`,
      name,
      category,
      address,
      latitude: lat,
      longitude: lng,
      regionId,
      source: 'offline_index',
      availableOffline: true,
      createdAt: now,
      ...(altNames.length > 0 ? { altNames } : {}),
    };
    byKey.set(key, place);
  }

  return [...byKey.values()];
}

/**
 * Fetches named places inside a bounding box with one Overpass API request
 * so the downloaded offline pack has rich searchable places without hitting
 * Nominatim's 1 req/sec rate limit. Tries a second mirror if the first fails.
 */
export async function fetchOverpassPlacesInBbox(
  regionId: string,
  bbox: BoundingBox,
  areaLabel: string,
  signal?: AbortSignal,
): Promise<Destination[]> {
  if (signal?.aborted) return [];
  const query = buildOverpassPlacesQuery(bbox);
  // One deadline for all mirrors so a slow server cannot hold a finished pack open.
  const deadline = Date.now() + OVERPASS_PLACE_TIMEOUT_MS;

  for (const endpoint of OVERPASS_PLACE_ENDPOINTS) {
    const remaining = deadline - Date.now();
    if (signal?.aborted || remaining <= 0) return [];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remaining);
    signal?.addEventListener('abort', () => controller.abort(), { once: true });

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'User-Agent': 'KIP-Offline-Pathfinder/0.2',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const data = (await res.json()) as OverpassResponse;
      const places = parseOverpassPlaces(data.elements ?? [], regionId, areaLabel);
      if (places.length > 0) return places;
    } catch {
      // Try the next mirror / fallback caller
    } finally {
      clearTimeout(timer);
    }
  }
  return [];
}
