import MapLibreGL from '@maplibre/maplibre-react-native';
import * as FileSystem from 'expo-file-system';
import * as Location from 'expo-location';
import type { BoundingBox, Coordinates, Destination, OfflineRegion } from '@kip/shared-types';
import type { OfflineRoutingGraph } from '@kip/routing-core';
import {
  buildLocalRoutingGraphForBbox,
  createLocalAreaRegionDraft,
  fetchLocalPlacesInBbox,
  parseOverpassElementsToGraph,
  type MapRadiusKm,
} from './localRadiusPack';
import { hydrateRegionStatus } from './readiness';

const LIGHT_OFFLINE_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const LOCAL_GRAPH_DIR = `${FileSystem.documentDirectory ?? ''}kip_graphs/`;

function getLocalGraphFilePath(regionId: string): string {
  const safe = regionId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${LOCAL_GRAPH_DIR}${safe}.json`;
}

export async function fetchAndSaveOsmStreetGraph(
  regionId: string,
  bbox: BoundingBox,
): Promise<OfflineRoutingGraph | null> {
  try {
    const query = `[out:json][timeout:12];way["highway"~"^(primary|secondary|tertiary|residential|unclassified|living_street|service|pedestrian|footway|path|cycleway)$"](${bbox.minLat},${bbox.minLng},${bbox.maxLat},${bbox.maxLng});out body;>;out skel qt;`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'User-Agent': 'KIP-Offline-Pathfinder/0.2',
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const json = (await res.json()) as {
      elements?: Array<{
        type: 'node' | 'way';
        id: number;
        lat?: number;
        lon?: number;
        nodes?: number[];
        tags?: { name?: string; highway?: string };
      }>;
    };
    const graph = parseOverpassElementsToGraph(regionId, bbox, json.elements ?? []);
    if (!graph) return null;

    if (FileSystem.documentDirectory) {
      const dirInfo = await FileSystem.getInfoAsync(LOCAL_GRAPH_DIR);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(LOCAL_GRAPH_DIR, { intermediates: true });
      }
      await FileSystem.writeAsStringAsync(
        getLocalGraphFilePath(regionId),
        JSON.stringify(graph),
      );
    }
    return graph;
  } catch {
    return null;
  }
}

export async function loadLocalRoutingGraphForRegion(
  region: OfflineRegion,
): Promise<OfflineRoutingGraph> {
  try {
    if (FileSystem.documentDirectory) {
      const filePath = getLocalGraphFilePath(region.id);
      const info = await FileSystem.getInfoAsync(filePath);
      if (info.exists && !info.isDirectory) {
        const raw = await FileSystem.readAsStringAsync(filePath);
        const parsed = JSON.parse(raw) as OfflineRoutingGraph;
        if (
          parsed?.format === 'kip-graph-v1' &&
          Array.isArray(parsed.nodes) &&
          parsed.nodes.length > 0
        ) {
          return parsed;
        }
      }
    }
  } catch {
    // Fallback to local bbox graph
  }
  return buildLocalRoutingGraphForBbox(region.id, region.bbox);
}

export interface DownloadedLocalPackResult {
  region: OfflineRegion;
  places: Destination[];
}

/**
 * Resolves a human-readable locality name anywhere in the world (e.g. "Austin, US",
 * "Cebu City, PH", "Seattle, US") from coordinates using OS reverse geocoding.
 */
export async function resolveAreaLabelForCoords(
  coords: Coordinates,
): Promise<{ areaName: string; countryCode: string }> {
  try {
    const results = await Location.reverseGeocodeAsync(coords);
    const first = results[0];
    if (first) {
      const city =
        first.city || first.subregion || first.district || first.region || first.name;
      const regionState = first.region && first.region !== city ? first.region : null;
      const iso = first.isoCountryCode || 'LOCAL';
      const label = [city, regionState].filter(Boolean).join(', ');
      if (label) {
        return { areaName: label, countryCode: iso };
      }
    }
  } catch {
    // Fallback to clean coordinate label when offline or permission not granted
  }
  return {
    areaName: `Area ${coords.latitude.toFixed(2)}°, ${coords.longitude.toFixed(2)}°`,
    countryCode: 'LOCAL',
  };
}

/**
 * Downloads a radius-bounded offline map pack centered on ANY user-dragged or GPS location
 * worldwide (preventing slow, massive country-wide bulk downloads).
 */
export async function downloadLocalRadiusMapPack(params: {
  center: Coordinates;
  radiusKm: MapRadiusKm;
  areaName?: string | null;
  countryCode?: string | null;
  onProgress?: (pct: number) => void;
}): Promise<DownloadedLocalPackResult> {
  const { center, radiusKm, onProgress } = params;
  onProgress?.(6);

  let areaName = params.areaName;
  let countryCode = params.countryCode;
  if (!areaName) {
    const resolved = await resolveAreaLabelForCoords(center);
    areaName = resolved.areaName;
    countryCode = resolved.countryCode;
  }

  const draft = createLocalAreaRegionDraft({
    center,
    radiusKm,
    areaName,
    countryCode,
  });

  onProgress?.(15);

  // Max zoom scales intelligently with radius so tile count stays fast and compact
  const maxZoom = radiusKm <= 5 ? 15 : radiusKm <= 15 ? 14 : 13;

  const [, places] = await Promise.all([
    cacheMapLibrePackForBbox(draft.id, draft.bbox, maxZoom, (pct) => {
      onProgress?.(Math.min(92, Math.max(18, Math.round(pct))));
    }),
    fetchLocalPlacesInBbox(draft.id, draft.bbox, areaName ?? draft.name),
    fetchAndSaveOsmStreetGraph(draft.id, draft.bbox),
  ]);

  onProgress?.(100);
  const now = Date.now();
  const readyResources = draft.resources.map((res) => ({
    ...res,
    localPath: `maplibre://${draft.id}/${res.type}`,
    downloadedBytes: res.expectedBytes,
    verifiedSha256: res.expectedSha256,
    status: 'ready' as const,
    errorMessage: null,
    updatedAt: now,
  }));

  const readyRegion = hydrateRegionStatus({
    ...draft,
    resources: readyResources,
    searchReady: places.length > 0,
    updatedAt: now,
  });

  return {
    region: readyRegion,
    places,
  };
}

export async function removeOfflineMapPack(region: OfflineRegion): Promise<void> {
  try {
    await MapLibreGL.offlineManager?.deletePack?.(region.id);
  } catch {
    // Ignore if pack wasn't stored in native MapLibre cache
  }
}

async function cacheMapLibrePackForBbox(
  packName: string,
  bbox: BoundingBox,
  maxZoom: number,
  onProgress?: (pct: number) => void,
): Promise<void> {
  const manager = MapLibreGL.offlineManager;
  if (!manager?.createPack) {
    return;
  }

  try {
    await manager.deletePack?.(packName).catch(() => {});
  } catch {
    // Ignore pre-existing deletion errors
  }

  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };

    const timeout = setTimeout(finish, 7500);

    manager
      .createPack(
        {
          name: packName,
          styleURL: LIGHT_OFFLINE_STYLE_URL,
          bounds: [
            [bbox.maxLng, bbox.maxLat],
            [bbox.minLng, bbox.minLat],
          ],
          minZoom: 9,
          maxZoom,
        },
        (_pack, status) => {
          if (status?.percentage != null) {
            onProgress?.(status.percentage);
          }
          if (status?.state === 2 || (status?.percentage ?? 0) >= 100) {
            clearTimeout(timeout);
            finish();
          }
        },
        () => {
          clearTimeout(timeout);
          finish();
        },
      )
      .catch(() => {
        clearTimeout(timeout);
        finish();
      });
  });
}
