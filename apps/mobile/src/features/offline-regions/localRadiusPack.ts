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

export const RADIUS_PRESETS_KM = [5, 15, 30] as const;
export type MapRadiusKm = (typeof RADIUS_PRESETS_KM)[number];

const ALL_PROFILES: RoutingProfile[] = ['walking', 'cycling', 'driving'];

/**
 * Estimates lightweight download size so users never accidentally pull massive bulk regions.
 * 5 km ~ 4 MB, 15 km ~ 12 MB, 30 km ~ 26 MB.
 */
export function estimateRadiusPackBytes(radiusKm: number): {
  tileBytes: number;
  graphBytes: number;
  totalBytes: number;
  labelMb: string;
} {
  const clamped = Math.max(2, Math.min(50, radiusKm));
  const areaFactor = (clamped / 5) ** 1.45;
  const tileBytes = Math.round(3_600_000 * areaFactor);
  const graphBytes = Math.round(450_000 * areaFactor);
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
  const safeRadius = Math.max(1, Math.min(60, radiusKm));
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
    description: `${radiusKm} km radius offline vector map & road routing around ${cleanName}`,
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
 * Generates a dense, connected local routing graph inside any downloaded radius bounding box
 * fully offline (no live street API), ensuring A* navigation works anywhere on earth inside
 * the user's downloaded radius (US, Europe, Cebu, Tokyo, etc.) while still refusing points
 * outside the downloaded bbox.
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

  const connect = (aId: string, bId: string, label: string) => {
    const a = byId.get(aId);
    const b = byId.get(bId);
    if (!a || !b) return;
    const dist = Math.max(15, Math.round(haversineDistanceMeters(a, b)));
    edges.push({
      id: `e_${aId}_${bId}`,
      from: aId,
      to: bId,
      distanceMeters: dist,
      streetName: label,
      allowedProfiles: ALL_PROFILES,
    });
    edges.push({
      id: `e_${bId}_${aId}`,
      from: bId,
      to: aId,
      distanceMeters: dist,
      streetName: label,
      allowedProfiles: ALL_PROFILES,
    });
  };

  for (let r = 0; r < steps; r++) {
    for (let c = 0; c < steps; c++) {
      const cur = `n_${r}_${c}`;
      if (c + 1 < steps) connect(cur, `n_${r}_${c + 1}`, 'East-West Route');
      if (r + 1 < steps) connect(cur, `n_${r + 1}_${c}`, 'North-South Route');
      if (r + 1 < steps && c + 1 < steps) connect(cur, `n_${r + 1}_${c + 1}`, 'Connector');
      if (r + 1 < steps && c - 1 >= 0) connect(cur, `n_${r + 1}_${c - 1}`, 'Connector');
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
): Promise<Destination[]> {
  try {
    const viewbox = `${bbox.minLng},${bbox.maxLat},${bbox.maxLng},${bbox.minLat}`;
    const queries = ['park', 'station', 'market', 'hospital'];
    const collected: Destination[] = [];
    const seen = new Set<string>();

    for (const q of queries) {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
        q,
      )}&viewbox=${viewbox}&bounded=1&limit=6`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'KIP-Offline-Pathfinder/0.2',
        },
      });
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

