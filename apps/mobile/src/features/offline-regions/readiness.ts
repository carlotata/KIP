import type { OfflineRegion, OfflineResource } from '@kip/shared-types';

/**
 * Computes honest region readiness flags from individual resource statuses.
 * CRITICAL RULE: Map tiles alone MUST NEVER mark a region navigationReady.
 * Both `map_tiles` AND `routing_graph` must be verified `ready`.
 */
export function computeRegionReadiness(resources: OfflineResource[]): {
  mapReady: boolean;
  navigationReady: boolean;
  searchReady: boolean;
  totalBytes: number;
  downloadedBytes: number;
} {
  const mapReady = resources.some((r) => r.type === 'map_tiles' && r.status === 'ready');
  const routingReady = resources.some((r) => r.type === 'routing_graph' && r.status === 'ready');
  const searchReady = resources.some((r) => r.type === 'search_index' && r.status === 'ready');

  const totalBytes = resources.reduce((sum, r) => sum + r.expectedBytes, 0);
  const downloadedBytes = resources.reduce((sum, r) => sum + r.downloadedBytes, 0);

  return {
    mapReady,
    navigationReady: mapReady && routingReady,
    searchReady,
    totalBytes,
    downloadedBytes,
  };
}

export function hydrateRegionStatus(region: OfflineRegion): OfflineRegion {
  const readiness = computeRegionReadiness(region.resources);
  return {
    ...region,
    ...readiness,
    // Preserve searchReady when local radius packs populate offlineDestinations directly
    searchReady: readiness.searchReady || Boolean(region.searchReady),
  };
}
