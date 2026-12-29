import MapLibreGL from '@maplibre/maplibre-react-native';
import * as FileSystem from 'expo-file-system';
import * as Location from 'expo-location';
import type { BoundingBox, Coordinates, Destination, OfflineRegion } from '@kip/shared-types';
import type { OfflineRoutingGraph } from '@kip/routing-core';
import {
  createLocalAreaRegionDraft,
  fetchLocalPlacesInBbox,
  getMaxZoomForRadius,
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
import {
  classifyRoutingGraph,
  fetchOsmRoadGraphForBbox,
  REAL_OSM_GRAPH_VERSION,
  type RoutingGraphType,
} from './osmRoadGraph';

/**
 * Safety guards only. They never mark a pack ready; they report failure.
 * The timer restarts on every progress event, so a slow but moving download
 * is not cut off. A hard cap still ends a download that never finishes.
 */
const MAP_PACK_STALL_TIMEOUT_MS = 3 * 60 * 1000;
const MAP_PACK_HARD_TIMEOUT_MS = 45 * 60 * 1000;
const LOCAL_GRAPH_DIR = `${FileSystem.documentDirectory ?? ''}kip_graphs/`;

function getLocalGraphFilePath(regionId: string): string {
  const safe = regionId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${LOCAL_GRAPH_DIR}${safe}.json`;
}

/**
 * Fetches and saves the real OpenStreetMap road graph for a downloaded radius.
 * Returns null when the road data could not be fetched. It never saves a fake
 * grid as a routing graph.
 */
export async function buildAndSaveLocalRoutingGraph(
  regionId: string,
  bbox: BoundingBox,
): Promise<OfflineRoutingGraph | null> {
  const graph = await fetchOsmRoadGraphForBbox(regionId, bbox).catch(() => null);
  if (!graph) return null;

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
    // The graph is still usable from memory for this download.
  }
  return graph;
}

/**
 * Loads the saved real road graph for a region. Returns null when the file is
 * missing, broken, or an old fake grid from an earlier app version.
 */
export async function loadLocalRoutingGraphForRegion(
  region: OfflineRegion,
): Promise<OfflineRoutingGraph | null> {
  try {
    if (FileSystem.documentDirectory) {
      const filePath = getLocalGraphFilePath(region.id);
      const info = await FileSystem.getInfoAsync(filePath);
      if (info.exists && !info.isDirectory) {
        const raw = await FileSystem.readAsStringAsync(filePath);
        const parsed = JSON.parse(raw) as OfflineRoutingGraph;
        if (
          parsed?.format === 'kip-graph-v1' &&
          parsed.version === REAL_OSM_GRAPH_VERSION &&
          Array.isArray(parsed.nodes) &&
          parsed.nodes.length > 0 &&
          Array.isArray(parsed.edges) &&
          parsed.edges.length > 0
        ) {
          return parsed;
        }
      }
    }
  } catch {
    // Treat a broken file as missing road data.
  }
  return null;
}

/**
 * Tells which kind of routing graph is saved on disk for a pack. Reads only
 * the start of the file, where the format and version keys are.
 */
export async function getRoutingGraphTypeForRegion(
  regionId: string,
): Promise<RoutingGraphType> {
  try {
    if (!FileSystem.documentDirectory) return 'missing';
    const filePath = getLocalGraphFilePath(regionId);
    const info = await FileSystem.getInfoAsync(filePath);
    if (!info.exists || info.isDirectory) return 'missing';
    const head = await FileSystem.readAsStringAsync(filePath, {
      encoding: FileSystem.EncodingType.UTF8,
      position: 0,
      length: 1024,
    });
    const format = head.includes('"format":"kip-graph-v1"') ? 'kip-graph-v1' : null;
    const version = /"version":"([^"]*)"/.exec(head)?.[1];
    return classifyRoutingGraph({ format, version });
  } catch {
    return 'missing';
  }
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
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    // Reverse geocoding must not hold up a download when it is slow.
    const results = await Promise.race([
      Location.reverseGeocodeAsync(coords),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 8000);
      }),
    ]);
    if (timer) clearTimeout(timer);
    const first = results?.[0];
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
  } finally {
    if (timer) clearTimeout(timer);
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
  /** Aborting stops the pack wait and marks the download as cancelled. */
  signal?: AbortSignal;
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

  // Max zoom scales with radius so tile count stays fast and compact.
  const maxZoom = getMaxZoomForRadius(radiusKm);

  const [packResult, places, routingGraph] = await Promise.all([
    cacheMapLibrePackForBbox(
      getMapPackName(draft.id),
      draft.bbox,
      maxZoom,
      (pct) => {
        // Show the real pack progress. Keep 100 for a verified pack, so the
        // bar does not sit at a made-up cap while the last tiles finish.
        const real = Math.max(0, Math.min(100, pct));
        onProgress?.(Math.round(18 + (real / 100) * 81));
      },
      params.signal,
    ),
    fetchLocalPlacesInBbox(draft.id, draft.bbox, areaName ?? draft.name, params.signal),
    buildAndSaveLocalRoutingGraph(draft.id, draft.bbox),
  ]);

  if (!routingGraph) {
    throw new Error(
      'Could not download the road data for navigation. Check your connection and try again.',
    );
  }

  if (packResult.ok) {
    onProgress?.(100);
  }

  return {
    ...buildDownloadedRegion({ draft, places, routingGraph, packResult, now: Date.now() }),
    mapPackError: packResult.ok ? null : packResult.error,
  };
}

/** Builds the saved region from a finished pack, a place list and a routing graph. */
function buildDownloadedRegion(params: {
  draft: OfflineRegion;
  places: Destination[];
  routingGraph: OfflineRoutingGraph;
  packResult: MapPackResult;
  now: number;
}): { region: OfflineRegion; places: Destination[] } {
  const { draft, places, routingGraph, packResult, now } = params;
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
    const graphOk =
      routingGraph.version === 'osm-overpass-v1' &&
      routingGraph.nodes.length > 0 &&
      routingGraph.edges.length > 0;
    return {
      ...res,
      localPath: `maplibre://${draft.id}/${res.type}`,
      downloadedBytes: res.expectedBytes,
      verifiedSha256: null,
      status: graphOk ? ('ready' as const) : ('failed' as const),
      errorMessage: graphOk ? null : 'The local routing graph is empty.',
      updatedAt: now,
    };
  });

  const region = hydrateRegionStatus({
    ...draft,
    resources,
    searchReady: places.length > 0,
    updatedAt: now,
  });

  return { region, places };
}

/** Deletes a native pack that never finished, so a retry starts clean. */
export async function discardOfflinePack(packName: string): Promise<void> {
  try {
    await MapLibreGL.offlineManager?.deletePack?.(packName);
  } catch {
    // Ignore a missing pack
  }
}

/**
 * Finishes a download that the OS stopped before the app could save it.
 * Returns null when the native pack is missing or not complete.
 */
export async function finishPendingMapPack(job: {
  packName: string;
  center: Coordinates;
  radiusKm: number;
  areaName: string | null;
  countryCode: string | null;
}): Promise<DownloadedLocalPackResult | null> {
  const manager = MapLibreGL.offlineManager;
  if (!manager?.getPack) return null;

  const pack = await manager.getPack(job.packName);
  if (!pack) return null;

  const status = await pack.status();
  if (!isOfflinePackComplete(status)) return null;

  const packResult: MapPackResult = {
    ok: true,
    error: null,
    completedBytes: offlinePackDownloadedBytes(status),
  };

  const draft = createLocalAreaRegionDraft({
    center: job.center,
    radiusKm: job.radiusKm,
    areaName: job.areaName,
    countryCode: job.countryCode,
  });

  const [places, routingGraph] = await Promise.all([
    fetchLocalPlacesInBbox(draft.id, draft.bbox, job.areaName ?? draft.name),
    buildAndSaveLocalRoutingGraph(draft.id, draft.bbox),
  ]);

  if (!routingGraph) return null;

  // Best effort: the style is also fetched on demand for ready regions.
  await cacheMapStyleOnDevice().catch(() => null);

  return {
    ...buildDownloadedRegion({ draft, places, routingGraph, packResult, now: Date.now() }),
    mapPackError: null,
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
  // Clean up persisted local routing graph JSON so deleted packs don't leak disk space
  try {
    await FileSystem.deleteAsync(getLocalGraphFilePath(region.id), { idempotent: true });
  } catch {
    // Ignore if graph file doesn't exist
  }
}

async function cacheMapLibrePackForBbox(
  packName: string,
  bbox: BoundingBox,
  maxZoom: number,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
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
    let stallTimeout: ReturnType<typeof setTimeout> | null = null;
    let hardTimeout: ReturnType<typeof setTimeout> | null = null;

    const finish = (result: MapPackResult) => {
      if (settled) return;
      settled = true;
      if (stallTimeout) clearTimeout(stallTimeout);
      if (hardTimeout) clearTimeout(hardTimeout);
      resolve(result);
    };

    if (signal?.aborted) {
      finish({
        ok: false,
        error: 'Map download cancelled.',
        completedBytes: 0,
      });
      return;
    }

    const onAbort = () => {
      void manager.deletePack?.(packName).catch(() => {});
      finish({
        ok: false,
        error: 'Map download cancelled.',
        completedBytes: offlinePackDownloadedBytes(lastStatus),
      });
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    const armStallTimeout = () => {
      if (stallTimeout) clearTimeout(stallTimeout);
      stallTimeout = setTimeout(() => {
        void manager.deletePack?.(packName).catch(() => {});
        finish({
          ok: false,
          error: 'Map download stopped making progress. Check your connection and try again.',
          completedBytes: offlinePackDownloadedBytes(lastStatus),
        });
      }, MAP_PACK_STALL_TIMEOUT_MS);
    };

    armStallTimeout();
    hardTimeout = setTimeout(() => {
      void manager.deletePack?.(packName).catch(() => {});
      finish({
        ok: false,
        error: 'Map download took too long and was stopped. Try a smaller radius.',
        completedBytes: offlinePackDownloadedBytes(lastStatus),
      });
    }, MAP_PACK_HARD_TIMEOUT_MS);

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
          if (settled) return;
          if (status?.percentage != null) {
            onProgress?.(status.percentage);
          }
          // Progress arrived, so the download is alive. Restart the stall timer.
          armStallTimeout();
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
