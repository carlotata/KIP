import type {
  BoundingBox,
  Coordinates,
  Destination,
  OfflineRegion,
  RoutingProfile,
} from '@kip/shared-types';
import { haversineDistanceMeters } from '@kip/activity-core';
import type { GraphEdge, GraphNode, OfflineRoutingGraph } from '@kip/routing-core';
import { hydrateRegionStatus } from './readiness';
import { MAP_STYLE_URL, MAP_STYLE_VERSION } from '../../config/mapStyle';

export const RADIUS_MIN_KM = 1;
/**
 * Upper bound is a storage guard, not a product limit. Any radius from 1 km
 * to 500 km is allowed; the tile zoom drops as the radius grows so the pack
 * stays a size a phone can hold.
 */
export const RADIUS_MAX_KM = 500;
export const RADIUS_DEFAULT_KM = 15;

/** Lowest zoom stored in every pack, so the area stays readable when zoomed out. */
const MIN_PACK_ZOOM = 9;
const ESTIMATED_BYTES_PER_TILE = 26_000;

/** The user picks any radius in km between the min and the max. */
export type MapRadiusKm = number;

export function clampRadiusKm(radiusKm: number): number {
  if (!Number.isFinite(radiusKm)) return RADIUS_DEFAULT_KM;
  return Math.max(RADIUS_MIN_KM, Math.min(RADIUS_MAX_KM, Math.round(radiusKm)));
}

const ALL_PROFILES: RoutingProfile[] = ['walking', 'cycling', 'driving'];

/**
 * Highest tile zoom stored for a radius. A big radius keeps one tile per
 * roughly 20 km, so the file stays close to the same size for every radius.
 */
export function getMaxZoomForRadius(radiusKm: number): number {
  const r = clampRadiusKm(radiusKm);
  if (r <= 5) return 15;
  if (r <= 15) return 14;
  if (r <= 50) return 13;
  if (r <= 150) return 12;
  if (r <= 300) return 11;
  return 10;
}

/** Screen zoom that fits the chosen radius in the framing map. */
export function getPreviewZoomForRadius(radiusKm: number): number {
  const dz = getMaxZoomForRadius(radiusKm) - 15;
  return 12.2 + dz * 1.0;
}

/**
 * Estimates the download size from the real tile count of the pack
 * (zoom 9 up to the pack max zoom). The estimate goes up with the radius.
 */
export function estimateRadiusPackBytes(radiusKm: number): {
  tileBytes: number;
  graphBytes: number;
  totalBytes: number;
  labelMb: string;
} {
  const clamped = clampRadiusKm(radiusKm);
  const maxZoom = getMaxZoomForRadius(clamped);
  const spanKm = clamped * 2;
  let tileCount = 0;
  for (let zoom = MIN_PACK_ZOOM; zoom <= maxZoom; zoom++) {
    const tileKm = 40075 / 2 ** zoom;
    const perSide = Math.max(1, Math.ceil(spanKm / tileKm));
    tileCount += perSide * perSide;
  }
  const tileBytes = Math.round(tileCount * ESTIMATED_BYTES_PER_TILE);
  const graphBytes = 60_000;
  const totalBytes = tileBytes + graphBytes;
  const mb = (totalBytes / 1_000_000).toFixed(1);
  return {
    tileBytes,
    graphBytes,
    totalBytes,
    labelMb: `~${mb} MB`,
  };
}

/**
 * Computes an exact latitude/longitude bounding box around ANY coordinates worldwide
 * for a chosen radius in kilometers (accounting for cosine latitude shrinkage).
 */
export function computeRadiusBoundingBox(
  center: Coordinates,
  radiusKm: number,
): BoundingBox {
  const safeRadius = clampRadiusKm(radiusKm);
  const latDelta = safeRadius / 111.32;
  const cosLat = Math.max(0.15, Math.cos((center.latitude * Math.PI) / 180));
  const lngDelta = safeRadius / (111.32 * cosLat);

  return {
    minLat: Number(Math.max(-85, center.latitude - latDelta).toFixed(5)),
    minLng: Number(Math.max(-180, center.longitude - lngDelta).toFixed(5)),
    maxLat: Number(Math.min(85, center.latitude + latDelta).toFixed(5)),
    maxLng: Number(Math.min(180, center.longitude + lngDelta).toFixed(5)),
  };
}

/**
 * Builds an un-downloaded OfflineRegion spec for any dragged center + radius worldwide.
 */
export function createLocalAreaRegionDraft(params: {
  center: Coordinates;
  radiusKm: number;
  areaName?: string | null;
  countryCode?: string | null;
}): OfflineRegion {
  const { center, radiusKm, areaName, countryCode } = params;
  const now = Date.now();
  const bbox = computeRadiusBoundingBox(center, radiusKm);
  const est = estimateRadiusPackBytes(radiusKm);
  const id = `local_${center.latitude.toFixed(3)}_${center.longitude.toFixed(3)}_${radiusKm}km`.replace(
    /[^a-zA-Z0-9_-]/g,
    '_',
  );

  const cleanName =
    areaName?.trim() ||
    `Local Area (${center.latitude.toFixed(3)}, ${center.longitude.toFixed(3)})`;

  return hydrateRegionStatus({
    id,
    name: `${cleanName} · ${radiusKm} km`,
    countryCode: (countryCode?.trim() || 'LOCAL').toUpperCase(),
    description: `${radiusKm} km radius offline vector map & estimated routing around ${cleanName}`,
    bbox,
    attribution: '© OpenStreetMap contributors',
    license: 'ODbL',
    version: '1.0.0',
    supportedRoutingModes: ALL_PROFILES,
    resources: [
      {
        id: `${id}_tiles`,
        regionId: id,
        type: 'map_tiles',
        version: MAP_STYLE_VERSION,
        format: 'maplibre-offline-pack',
        downloadUrl: MAP_STYLE_URL,
        localPath: null,
        expectedBytes: est.tileBytes,
        downloadedBytes: 0,
        // MapLibre native owns tile integrity; there is no external checksum.
        expectedSha256: '',
        verifiedSha256: null,
        status: 'not_downloaded',
        errorMessage: null,
        updatedAt: now,
      },
      {
        id: `${id}_graph`,
        regionId: id,
        type: 'routing_graph',
        version: '1.0.0',
        format: 'kip-graph-v1',
        downloadUrl: `local://kip-graph/${id}`,
        localPath: null,
        expectedBytes: est.graphBytes,
        downloadedBytes: 0,
        // Built and stored on the device; there is no external checksum.
        expectedSha256: '',
        verifiedSha256: null,
        status: 'not_downloaded',
        errorMessage: null,
        updatedAt: now,
      },
    ],
    navigationReady: false,
    mapReady: false,
    searchReady: false,
    totalBytes: est.totalBytes,
    downloadedBytes: 0,
    updatedAt: now,
  });
}

export function isPointInsideBbox(pt: Coordinates, bbox: BoundingBox): boolean {
  return (
    pt.latitude >= bbox.minLat &&
    pt.latitude <= bbox.maxLat &&
    pt.longitude >= bbox.minLng &&
    pt.longitude <= bbox.maxLng
  );
}

export function hasAnyDownloadedOfflineMap(regions: OfflineRegion[]): boolean {
  return regions.some((r) => r.navigationReady && r.mapReady);
}

/** True when at least one region has map tiles on the device. */
export function hasAnyMapTilesOnDevice(regions: OfflineRegion[]): boolean {
  return regions.some((r) => r.mapReady);
}

export function findCoveringDownloadedRegion(
  regions: OfflineRegion[],
  origin: Coordinates,
  destination: Coordinates,
): OfflineRegion | null {
  for (const reg of regions) {
    if (!reg.navigationReady) continue;
    if (isPointInsideBbox(origin, reg.bbox) && isPointInsideBbox(destination, reg.bbox)) {
      return reg;
    }
  }
  return null;
}

/**
 * Generates a connected local routing graph inside any downloaded radius bounding box,
 * fully offline (no live street API). The graph is a simplified grid with no street
 * names, so its routes are estimates, not real road guidance. Points outside the
 * downloaded bbox are still refused.
 */
export function buildLocalRoutingGraphForBbox(
  regionId: string,
  bbox: BoundingBox,
  gridSteps = 11,
): OfflineRoutingGraph {
  const steps = Math.max(5, Math.min(19, gridSteps));
  const nodes: GraphNode[] = [];
  const latSpan = bbox.maxLat - bbox.minLat;
  const lngSpan = bbox.maxLng - bbox.minLng;

  for (let r = 0; r < steps; r++) {
    for (let c = 0; c < steps; c++) {
      nodes.push({
        id: `n_${r}_${c}`,
        latitude: bbox.minLat + (latSpan * r) / (steps - 1),
        longitude: bbox.minLng + (lngSpan * c) / (steps - 1),
      });
    }
  }

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const edges: GraphEdge[] = [];

  const connect = (aId: string, bId: string) => {
    const a = byId.get(aId);
    const b = byId.get(bId);
    if (!a || !b) return;
    const dist = Math.max(15, Math.round(haversineDistanceMeters(a, b)));
    // No street names: the grid is not real road data.
    edges.push({
      id: `e_${aId}_${bId}`,
      from: aId,
      to: bId,
      distanceMeters: dist,
      streetName: null,
      allowedProfiles: ALL_PROFILES,
    });
    edges.push({
      id: `e_${bId}_${aId}`,
      from: bId,
      to: aId,
      distanceMeters: dist,
      streetName: null,
      allowedProfiles: ALL_PROFILES,
    });
  };

  for (let r = 0; r < steps; r++) {
    for (let c = 0; c < steps; c++) {
      const cur = `n_${r}_${c}`;
      if (c + 1 < steps) connect(cur, `n_${r}_${c + 1}`);
      if (r + 1 < steps) connect(cur, `n_${r + 1}_${c}`);
      if (r + 1 < steps && c + 1 < steps) connect(cur, `n_${r + 1}_${c + 1}`);
      if (r + 1 < steps && c - 1 >= 0) connect(cur, `n_${r + 1}_${c - 1}`);
    }
  }

  return {
    format: 'kip-graph-v1',
    regionId,
    version: '1.0.0',
    attribution: '© OpenStreetMap contributors',
    bbox,
    supportedProfiles: ALL_PROFILES,
    nodes,
    edges,
  };
}

/**
 * Fetches named places inside the user's chosen radius during download (while online)
 * via OpenStreetMap Nominatim bounded search so the user can search local places offline
 * anywhere in the world (US, PH, EU, etc.). Never blocks download if offline or rate-limited.
 */
export async function fetchLocalPlacesInBbox(
  regionId: string,
  bbox: BoundingBox,
  areaLabel: string,
  signal?: AbortSignal,
): Promise<Destination[]> {
  try {
    if (signal?.aborted) return [];
    const viewbox = `${bbox.minLng},${bbox.maxLat},${bbox.maxLng},${bbox.minLat}`;
    const queries = ['park', 'station', 'market', 'hospital'];
    const collected: Destination[] = [];
    const seen = new Set<string>();

    for (const q of queries) {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
        q,
      )}&viewbox=${viewbox}&bounded=1&limit=6`;
      // A slow or stuck place search must never hold up the map download.
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      signal?.addEventListener('abort', () => controller.abort(), { once: true });
      let res: Response;
      try {
        res = await fetch(url, {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'KIP-Offline-Pathfinder/0.2',
          },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      if (!res.ok) continue;
      const rows = (await res.json()) as Array<{
        place_id?: number | string;
        name?: string;
        display_name?: string;
        category?: string;
        lat?: string;
        lon?: string;
      }>;
      for (const row of rows) {
        const lat = Number(row.lat);
        const lng = Number(row.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const primaryName =
          row.name?.trim() || row.display_name?.split(',')[0]?.trim() || '';
        if (!primaryName || seen.has(primaryName.toLowerCase())) continue;
        seen.add(primaryName.toLowerCase());
        collected.push({
          id: `poi_${regionId}_${row.place_id ?? collected.length}`,
          name: primaryName,
          category: row.category ?? q,
          address: row.display_name?.split(',').slice(1, 3).join(',').trim() || areaLabel,
          latitude: lat,
          longitude: lng,
          regionId,
          source: 'offline_index',
          availableOffline: true,
          createdAt: Date.now(),
        });
      }
    }
    return collected;
  } catch {
    return [];
  }
}

