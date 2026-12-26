import MapLibreGL from '@maplibre/maplibre-react-native';
import * as FileSystem from 'expo-file-system';
import * as Location from 'expo-location';
import type { BoundingBox, Coordinates, Destination, OfflineRegion } from '@kip/shared-types';
import type { OfflineRoutingGraph } from '@kip/routing-core';
import {
  buildLocalRoutingGraphForBbox,
  createLocalAreaRegionDraft,
  fetchLocalPlacesInBbox,
  type MapRadiusKm,
} from './localRadiusPack';
import { hydrateRegionStatus } from './readiness';
import { MAP_STYLE_URL, getMapPackName } from '../../config/mapStyle';
import { cacheMapStyleOnDevice } from './styleCache';
import {
  OFFLINE_PACK_STATE_INVALID,
  isOfflinePackComplete,
  offlinePackDownloadedBytes,
  type OfflinePackProgress,
} from './mapPackStatus';

/**
 * Safety guard only. If the native pack never reports a terminal state, the
 * download is reported as failed so the region stays not_downloaded. It never
 * marks a pack ready.
 */
const MAP_PACK_WAIT_TIMEOUT_MS = 10 * 60 * 1000;
const LOCAL_GRAPH_DIR = `${FileSystem.documentDirectory ?? ''}kip_graphs/`;

function getLocalGraphFilePath(regionId: string): string {
  const safe = regionId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${LOCAL_GRAPH_DIR}${safe}.json`;
}

/**
 * Builds the routing graph on the device from the downloaded bbox. This uses
 * no network, so it works after the map tiles are downloaded and never depends
 * on a live OSM API. The graph is a deterministic local street grid.
 */
export async function buildAndSaveLocalRoutingGraph(
  regionId: string,
  bbox: BoundingBox,
): Promise<OfflineRoutingGraph> {
  const graph = buildLocalRoutingGraphForBbox(regionId, bbox);

  try {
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
  } catch {
    // The graph is still usable from memory; loadLocalRoutingGraphForRegion rebuilds it.
  }
  return graph;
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
  /** Non-null when the MapLibre tile pack did not finish. The region is then not ready. */
  mapPackError: string | null;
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

  const [packResult, places, routingGraph] = await Promise.all([
    cacheMapLibrePackForBbox(getMapPackName(draft.id), draft.bbox, maxZoom, (pct) => {
      onProgress?.(Math.min(92, Math.max(18, Math.round(pct))));
    }),
    fetchLocalPlacesInBbox(draft.id, draft.bbox, areaName ?? draft.name),
    buildAndSaveLocalRoutingGraph(draft.id, draft.bbox),
  ]);

  const now = Date.now();
  const resources = draft.resources.map((res) => {
    if (res.type === 'map_tiles') {
      if (!packResult.ok) {
        // Never claim tiles are ready when the native pack did not finish.
        return {
          ...res,
          localPath: null,
          downloadedBytes: packResult.completedBytes,
          verifiedSha256: null,
          status: 'not_downloaded' as const,
          errorMessage: packResult.error,
          updatedAt: now,
        };
      }
      return {
        ...res,
        localPath: `maplibre://${draft.id}/map_tiles`,
        downloadedBytes: packResult.completedBytes,
        verifiedSha256: null,
        status: 'ready' as const,
        errorMessage: null,
        updatedAt: now,
      };
    }
    return {
      ...res,
      localPath: `maplibre://${draft.id}/${res.type}`,
      downloadedBytes: res.expectedBytes,
      verifiedSha256: null,
      status: routingGraph.nodes.length > 0 ? ('ready' as const) : ('failed' as const),
      errorMessage:
        routingGraph.nodes.length > 0 ? null : 'The local routing graph is empty.',
      updatedAt: now,
    };
  });

  const region = hydrateRegionStatus({
    ...draft,
    resources,
    searchReady: places.length > 0,
    updatedAt: now,
  });

  if (packResult.ok) {
    onProgress?.(100);
  }

  return {
    region,
    places,
    mapPackError: packResult.ok ? null : packResult.error,
  };
}

interface MapPackResult {
  ok: boolean;
  error: string | null;
  completedBytes: number;
}

export async function removeOfflineMapPack(region: OfflineRegion): Promise<void> {
  // Delete the versioned pack name, and the bare region id from older builds.
  for (const name of [getMapPackName(region.id), region.id]) {
    try {
      await MapLibreGL.offlineManager?.deletePack?.(name);
    } catch {
      // Ignore if pack wasn't stored in native MapLibre cache
    }
  }
}

async function cacheMapLibrePackForBbox(
  packName: string,
  bbox: BoundingBox,
  maxZoom: number,
  onProgress?: (pct: number) => void,
): Promise<MapPackResult> {
  const manager = MapLibreGL.offlineManager;
  if (!manager?.createPack) {
    return {
      ok: false,
      error: 'Offline map packs are not available in this build.',
      completedBytes: 0,
    };
  }

  try {
    await manager.deletePack?.(packName).catch(() => {});
  } catch {
    // Ignore pre-existing deletion errors
  }

  const eventResult = await new Promise<MapPackResult>((resolve) => {
    let settled = false;
    let lastStatus: OfflinePackProgress | null = null;
    let timeout: ReturnType<typeof setTimeout> | null = null;

    const finish = (result: MapPackResult) => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      resolve(result);
    };

    timeout = setTimeout(() => {
      finish({
        ok: false,
        error: 'Map download timed out before the pack finished.',
        completedBytes: offlinePackDownloadedBytes(lastStatus),
      });
    }, MAP_PACK_WAIT_TIMEOUT_MS);

    manager
      .createPack(
        {
          name: packName,
          styleURL: MAP_STYLE_URL,
          bounds: [
            [bbox.maxLng, bbox.maxLat],
            [bbox.minLng, bbox.minLat],
          ],
          minZoom: 9,
          maxZoom,
        },
        (_pack, status) => {
          lastStatus = status;
          if (status?.percentage != null) {
            onProgress?.(status.percentage);
          }
          if (isOfflinePackComplete(status)) {
            finish({
              ok: true,
              error: null,
              completedBytes: offlinePackDownloadedBytes(status),
            });
          } else if (status?.state === OFFLINE_PACK_STATE_INVALID) {
            finish({
              ok: false,
              error: 'MapLibre marked the offline pack as invalid.',
              completedBytes: offlinePackDownloadedBytes(status),
            });
          }
        },
        (_pack, err) => {
          finish({
            ok: false,
            error: err?.message || 'Map download failed.',
            completedBytes: offlinePackDownloadedBytes(lastStatus),
          });
        },
      )
      .catch((err: unknown) => {
        finish({
          ok: false,
          error: err instanceof Error ? err.message : 'Map download failed.',
          completedBytes: offlinePackDownloadedBytes(lastStatus),
        });
      });
  });

  if (!eventResult.ok) return eventResult;

  // Confirm with the native pack status stored on disk, not only the event.
  try {
    const pack = await manager.getPack?.(packName);
    if (!pack) {
      return {
        ok: false,
        error: 'The offline map pack was not found after download.',
        completedBytes: eventResult.completedBytes,
      };
    }
    const status = await pack.status();
    if (!isOfflinePackComplete(status)) {
      return {
        ok: false,
        error: 'The offline map pack did not finish downloading.',
        completedBytes: offlinePackDownloadedBytes(status),
      };
    }
    const confirmedBytes =
      offlinePackDownloadedBytes(status) || eventResult.completedBytes;

    // Save the style JSON now, while the user is online. Without it the map
    // cannot open offline even when every tile is on the device.
    const stylePath = await cacheMapStyleOnDevice();
    if (!stylePath) {
      return {
        ok: false,
        error: 'The map style could not be saved for offline use.',
        completedBytes: confirmedBytes,
      };
    }

    return {
      ok: true,
      error: null,
      completedBytes: confirmedBytes,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not verify the offline map pack.',
      completedBytes: eventResult.completedBytes,
    };
  }
}
