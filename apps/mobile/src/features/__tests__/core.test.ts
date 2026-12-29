import { describe, expect, it } from 'vitest';
import type { OfflineRegion, OfflineResource } from '@kip/shared-types';
import { computeRegionReadiness, hydrateRegionStatus } from '../offline-regions/readiness';
import { parseOsmRoadGraph } from '../offline-regions/osmRoadGraph';
import {
  clampRadiusKm,
  computeRadiusBoundingBox,
  createLocalAreaRegionDraft,
  estimateRadiusPackBytes,
  findCoveringDownloadedRegion,
  hasAnyDownloadedOfflineMap,
  hasAnyMapTilesOnDevice,
} from '../offline-regions/localRadiusPack';
import {
  CURATED_GGUF_MODELS,
  evaluateModelCompatibility,
  selectRecommendedModel,
} from '../ai/deviceCapability';
import { KipAIToolRegistry, stripHiddenChainOfThought } from '../ai/toolRegistry';
import { KipLocalAIEngine } from '../ai/localAiEngine';
import { OfflineNavigationService } from '../navigation/navigationService';
import {
  isOfflinePackComplete,
  offlinePackDownloadedBytes,
} from '../offline-regions/mapPackStatus';
import { parsePendingMapPackJob } from '../offline-regions/pendingPackRecord';
import {
  DEFAULT_MAP_STYLE_URL,
  MAP_STYLE_URL,
  MAP_STYLE_VERSION,
  absolutizeStyleUrls,
  getMapPackName,
} from '../../config/mapStyle';

describe('KIP mobile 100% offline core subsystems', () => {
  it('never marks a region navigationReady when only map_tiles are downloaded', () => {
    const mapOnly: OfflineResource[] = [
      {
        id: 'r1',
        regionId: 'bay-area',
        type: 'map_tiles',
        version: '1',
        format: 'pmtiles',
        downloadUrl: 'https://example.com/map.pmtiles',
        localPath: '/local/map.pmtiles',
        expectedBytes: 1000,
        downloadedBytes: 1000,
        expectedSha256: 'abc',
        verifiedSha256: 'abc',
        status: 'ready',
        errorMessage: null,
        updatedAt: 1,
      },
      {
        id: 'r2',
        regionId: 'bay-area',
        type: 'routing_graph',
        version: '1',
        format: 'kip-graph-v1',
        downloadUrl: 'https://example.com/graph.json',
        localPath: null,
        expectedBytes: 500,
        downloadedBytes: 0,
        expectedSha256: 'def',
        verifiedSha256: null,
        status: 'not_downloaded',
        errorMessage: null,
        updatedAt: 1,
      },
    ];

    const readiness = computeRegionReadiness(mapOnly);
    expect(readiness.mapReady).toBe(true);
    expect(readiness.navigationReady).toBe(false);
  });

  it('never treats an unfinished or empty MapLibre pack as ready', () => {
    const activeAndroidAtFullPercent = {
      state: 1,
      percentage: 100,
      completedResourceCount: 50,
      completedResourceSize: 1000,
      completedTileCount: 5,
      completedTileSize: 1000,
      requiredResourceCount: 50,
    };

    expect(isOfflinePackComplete(null)).toBe(false);
    // Android Active (state 1) at 100% is still not complete.
    expect(isOfflinePackComplete(activeAndroidAtFullPercent)).toBe(false);
    // Android Complete (state 2) below 100% (or iOS Active) is not complete.
    expect(
      isOfflinePackComplete({
        ...activeAndroidAtFullPercent,
        state: 2,
        percentage: 99,
      }),
    ).toBe(false);
    // Android Complete (state 2) at 100% with all resources IS complete.
    expect(
      isOfflinePackComplete({
        ...activeAndroidAtFullPercent,
        state: 2,
        percentage: 100,
      }),
    ).toBe(true);
    expect(
      isOfflinePackComplete({
        ...activeAndroidAtFullPercent,
        state: 3,
        completedResourceCount: 49,
      }),
    ).toBe(false);
    expect(
      isOfflinePackComplete({
        ...activeAndroidAtFullPercent,
        state: 3,
        requiredResourceCount: 0,
      }),
    ).toBe(false);
    expect(isOfflinePackComplete({ ...activeAndroidAtFullPercent, state: 4 })).toBe(false);
    expect(isOfflinePackComplete({ ...activeAndroidAtFullPercent, state: 3 })).toBe(true);
    expect(offlinePackDownloadedBytes({ ...activeAndroidAtFullPercent, state: 3 })).toBe(1000);
    expect(offlinePackDownloadedBytes(null)).toBe(0);
  });

  it('refuses to calculate offline route when region is not navigationReady', async () => {
    const nav = new OfflineNavigationService();
    const region: OfflineRegion = {
      id: 'bay',
      name: 'Bay Area',
      countryCode: 'US',
      description: 'Test',
      bbox: { minLat: 37, minLng: -123, maxLat: 38, maxLng: -122 },
      attribution: '© OpenStreetMap contributors',
      license: 'ODbL',
      version: '1',
      supportedRoutingModes: ['walking'],
      resources: [],
      navigationReady: false,
      mapReady: true,
      searchReady: false,
      totalBytes: 0,
      downloadedBytes: 0,
      updatedAt: 1,
    };

    await expect(
      nav.calculateOfflineRoutes({
        region,
        origin: { latitude: 37.7, longitude: -122.4 },
        destination: { latitude: 37.8, longitude: -122.4 },
        profile: 'walking',
      }),
    ).rejects.toMatchObject({ code: 'MISSING_ROUTING_GRAPH' });
  });

  it('supports worldwide radius-bounded local map packs (US, PH, etc.) and gates routing strictly inside the downloaded radius', async () => {
    // Example 1: User in Austin, US chooses a compact 15 km radius (no giant bulk country download)
    const austinCenter = { latitude: 30.2672, longitude: -97.7431 };
    const draft = createLocalAreaRegionDraft({
      center: austinCenter,
      radiusKm: 15,
      areaName: 'Austin, TX',
      countryCode: 'US',
    });

    expect(hasAnyDownloadedOfflineMap([draft])).toBe(false);
    expect(estimateRadiusPackBytes(5).totalBytes).toBeLessThan(
      estimateRadiusPackBytes(30).totalBytes,
    );

    // Mark downloaded
    const downloaded = hydrateRegionStatus({
      ...draft,
      resources: draft.resources.map((r) => ({
        ...r,
        localPath: `/local/${r.id}`,
        downloadedBytes: r.expectedBytes,
        verifiedSha256: r.expectedSha256,
        status: 'ready',
      })),
    });

    expect(hasAnyDownloadedOfflineMap([downloaded])).toBe(true);
    expect(hasAnyMapTilesOnDevice([draft])).toBe(false);
    expect(hasAnyMapTilesOnDevice([downloaded])).toBe(true);

    // Direct Current Location -> Destination inside Austin 15 km radius succeeds
    const nearbyDest = { latitude: 30.295, longitude: -97.735 };
    const covering = findCoveringDownloadedRegion([downloaded], austinCenter, nearbyDest);
    expect(covering?.id).toBe(downloaded.id);

    const nav = new OfflineNavigationService();
    const roadGraph = parseOsmRoadGraph(downloaded.id, downloaded.bbox, {
      elements: [
        { type: 'node', id: 1, lat: 30.2674, lon: -97.7431 },
        { type: 'node', id: 2, lat: 30.2780, lon: -97.7415 },
        { type: 'node', id: 3, lat: 30.2870, lon: -97.7380 },
        { type: 'node', id: 4, lat: 30.2948, lon: -97.7350 },
        {
          type: 'way',
          id: 100,
          nodes: [1, 2, 3, 4],
          tags: { highway: 'residential', name: 'Congress Ave' },
        },
      ],
    });
    expect(roadGraph).not.toBeNull();
    nav.registerLocalGraph(roadGraph!);
    const routes = await nav.calculateOfflineRoutes({
      region: downloaded,
      origin: austinCenter,
      destination: nearbyDest,
      profile: 'walking',
    });
    expect(routes.length).toBeGreaterThan(0);
    expect(routes[0]!.distanceMeters).toBeGreaterThan(1000);
    // The route starts at the real position, follows the road, and ends at the destination.
    expect(routes[0]!.geometry[0]).toEqual(austinCenter);
    expect(routes[0]!.geometry[routes[0]!.geometry.length - 1]).toEqual(nearbyDest);
    expect(routes[0]!.maneuvers.some((m) => m.streetName === 'Congress Ave')).toBe(true);

    // Far destination outside the downloaded 15 km radius (e.g. Dallas) is cleanly rejected
    const outsideDest = { latitude: 32.7767, longitude: -96.797 };
    expect(
      findCoveringDownloadedRegion([downloaded], austinCenter, outsideDest),
    ).toBeNull();

    // Example 2: Works identically for Cebu, PH or any latitude worldwide
    const cebuBbox = computeRadiusBoundingBox({ latitude: 10.3157, longitude: 123.8854 }, 10);
    expect(cebuBbox.maxLat - cebuBbox.minLat).toBeGreaterThan(0.15);
    expect(cebuBbox.maxLat - cebuBbox.minLat).toBeLessThan(0.22);
  });

  it('reads a pending download marker so an interrupted pack can be saved on start', () => {
    const raw = JSON.stringify({
      packName: 'local_10_2_15km@ofm-positron-v1',
      center: { latitude: 10.3157, longitude: 123.8854 },
      radiusKm: 15,
      areaName: 'Cebu, PH',
      countryCode: 'PH',
    });
    expect(parsePendingMapPackJob(raw)).toMatchObject({
      packName: 'local_10_2_15km@ofm-positron-v1',
      radiusKm: 15,
      areaName: 'Cebu, PH',
    });

    expect(parsePendingMapPackJob(null)).toBeNull();
    expect(parsePendingMapPackJob('')).toBeNull();
    expect(parsePendingMapPackJob('not json')).toBeNull();
    expect(parsePendingMapPackJob(JSON.stringify({ radiusKm: 15 }))).toBeNull();
  });

  it('accepts any radius in km instead of fixed presets', () => {
    expect(clampRadiusKm(0)).toBe(1);
    expect(clampRadiusKm(7)).toBe(7);
    // Radii far above the old 50 km cap are allowed.
    expect(clampRadiusKm(120)).toBe(120);
    expect(clampRadiusKm(999)).toBe(500);
    expect(clampRadiusKm(Number.NaN)).toBe(15);
    expect(estimateRadiusPackBytes(7).totalBytes).toBeGreaterThan(
      estimateRadiusPackBytes(6).totalBytes,
    );
    expect(estimateRadiusPackBytes(120).totalBytes).toBeGreaterThan(
      estimateRadiusPackBytes(50).totalBytes,
    );
    // A big radius must produce a real bounding box, not a capped 60 km one.
    const bigBox = computeRadiusBoundingBox({ latitude: 10.3157, longitude: 123.8854 }, 120);
    expect(bigBox.maxLat - bigBox.minLat).toBeGreaterThan(2);
  });

  it('uses one versioned map style so offline packs stay separate from older tiles', () => {
    expect(MAP_STYLE_URL).toBe(DEFAULT_MAP_STYLE_URL);
    expect(getMapPackName('local_1_2_5km')).toBe(
      `local_1_2_5km@${MAP_STYLE_VERSION}`,
    );

    const draft = createLocalAreaRegionDraft({
      center: { latitude: 10.3157, longitude: 123.8854 },
      radiusKm: 5,
      areaName: 'Cebu, PH',
      countryCode: 'PH',
    });
    const tiles = draft.resources.find((r) => r.type === 'map_tiles')!;
    expect(tiles.downloadUrl).toBe(MAP_STYLE_URL);
    // MapLibre owns tile integrity, so there must be no fake checksum.
    expect(tiles.expectedSha256).toBe('');
    expect(draft.resources.find((r) => r.type === 'routing_graph')!.expectedSha256).toBe('');
  });

  it('makes a cached style JSON self-contained for offline use', () => {
    const style = {
      version: 8,
      sprite: '/sprites/ofm_f384/ofm',
      glyphs: '/fonts/{fontstack}/{range}.pbf',
      sources: {
        openmaptiles: { type: 'vector', url: '/planet', tiles: ['/t/{z}/{x}/{y}.pbf'] },
        raster: { type: 'raster', tiles: ['https://cdn.example.com/r/{z}/{x}/{y}.png'] },
      },
    };

    const cached = absolutizeStyleUrls(style, DEFAULT_MAP_STYLE_URL);
    expect(cached.sprite).toBe('https://tiles.openfreemap.org/sprites/ofm_f384/ofm');
    expect(cached.glyphs).toBe('https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf');
    const sources = cached.sources as Record<string, { url?: string; tiles?: string[] }>;
    expect(sources.openmaptiles!.url).toBe('https://tiles.openfreemap.org/planet');
    expect(sources.openmaptiles!.tiles![0]).toBe('https://tiles.openfreemap.org/t/{z}/{x}/{y}.pbf');
    // Absolute URLs stay untouched.
    expect(sources.raster!.tiles![0]).toBe('https://cdn.example.com/r/{z}/{x}/{y}.png');
  });

  it('selects hardware-appropriate GGUF model and rejects models exceeding device RAM', () => {
    const lowRamDevice = {
      platform: 'android' as const,
      totalRamMb: 3072,
      availableRamMb: 1500,
      cpuCores: 4,
      hasGpuAcceleration: false,
      freeStorageMb: 4000,
    };
    const bigModel = CURATED_GGUF_MODELS[0]!;
    expect(CURATED_GGUF_MODELS).toHaveLength(1);
    expect(bigModel.parameterCountB).toBe(3.0);
    expect(evaluateModelCompatibility(bigModel, lowRamDevice).compatible).toBe(false);
    expect(selectRecommendedModel(CURATED_GGUF_MODELS, lowRamDevice)).toBeNull();

    const capableDevice = {
      ...lowRamDevice,
      totalRamMb: 6144,
      freeStorageMb: 6000,
    };
    expect(selectRecommendedModel(CURATED_GGUF_MODELS, capableDevice)?.parameterCountB).toBe(3.0);
  });

  it('enforces AI tool allowlist, strips hidden chain-of-thought, and refuses fake AI replies when unloaded', async () => {
    expect(stripHiddenChainOfThought('<think>secret reasoning</think>Your walk was 4.2 km.')).toBe(
      'Your walk was 4.2 km.',
    );

    const registry = new KipAIToolRegistry({
      get_current_location: async () => ({ lat: 37.77, lng: -122.41 }),
      get_active_navigation: async () => ({ active: false }),
      get_destination_details: async () => ({}),
      get_activity_summary: async () => ({}),
      get_recent_activities: async () => ({ activities: [] }),
      get_weekly_statistics: async () => ({ totalMeters: 12000 }),
      search_downloaded_places: async () => ({ places: [] }),
      get_offline_region_status: async () => ({ regions: [] }),
    });

    const denied = await registry.execute('execute_raw_sql', { sql: 'SELECT * FROM users' });
    expect(denied.ok).toBe(false);
    expect(denied.error).toContain('not permitted');

    const engine = new KipLocalAIEngine();
    const reply = await engine.generateReply({
      history: [],
      userPrompt: 'Summarize my walk',
      authorizedContextSummary: 'none',
    });
    expect(reply.ok).toBe(false);
    expect(reply.content).toContain('No local AI model is currently loaded');
  });
});
