import { describe, expect, it } from 'vitest';
import type { OfflineRegion, OfflineResource, SyncOperation } from '@kip/shared-types';
import { computeRegionReadiness } from '../offline-regions/readiness';
import {
  CURATED_GGUF_MODELS,
  evaluateModelCompatibility,
  selectRecommendedModel,
} from '../ai/deviceCapability';
import { KipAIToolRegistry, stripHiddenChainOfThought } from '../ai/toolRegistry';
import { KipLocalAIEngine } from '../ai/localAiEngine';
import {
  LocalFirstSyncEngine,
  migrateGuestRecordsToUser,
  shouldAcceptServerRecord,
} from '../synchronization/syncEngine';
import { OfflineNavigationService } from '../navigation/navigationService';

describe('KIP mobile core subsystems', () => {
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

  it('selects hardware-appropriate GGUF model and rejects models exceeding device RAM', () => {
    const lowRamDevice = {
      platform: 'android' as const,
      totalRamMb: 3072,
      availableRamMb: 1500,
      cpuCores: 4,
      hasGpuAcceleration: false,
      freeStorageMb: 4000,
    };
    const bigModel = CURATED_GGUF_MODELS.find((m) => m.parameterCountB === 3.0)!;
    expect(evaluateModelCompatibility(bigModel, lowRamDevice).compatible).toBe(false);

    const rec = selectRecommendedModel(CURATED_GGUF_MODELS, lowRamDevice);
    expect(rec?.parameterCountB).toBe(0.5);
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

  it('preserves local records on sync failure, protects newer local data, and migrates guest records safely', async () => {
    expect(shouldAcceptServerRecord(2000, 1500)).toBe(false);
    expect(shouldAcceptServerRecord(1500, 2000)).toBe(true);

    const guestActivities = [
      { id: 'a1', userId: null as string | null },
      { id: 'a2', userId: 'existing-user' as string | null },
    ];
    const migrated = migrateGuestRecordsToUser(guestActivities, 'new-user-123');
    expect(migrated[0]!.userId).toBe('new-user-123');
    expect(migrated[1]!.userId).toBe('existing-user');

    const failingEngine = new LocalFirstSyncEngine({
      pushBatch: async () => {
        throw new Error('Offline');
      },
    });
    const op: SyncOperation = {
      id: 'op1',
      idempotencyKey: '11111111-1111-4111-8111-111111111111',
      entityType: 'activity',
      entityId: 'a1',
      operation: 'upsert',
      payloadJson: '{}',
      status: 'pending',
      retryCount: 0,
      nextRetryAt: null,
      lastError: null,
      createdAt: 1000,
      updatedAt: 1000,
    };
    const res = await failingEngine.flushOutbox([op], null, 5000);
    expect(res.summary.failedCount).toBe(1);
    expect(res.updatedOps[0]!.status).toBe('failed');
    expect(res.updatedOps[0]!.retryCount).toBe(1);
    expect(res.updatedOps[0]!.nextRetryAt).toBeGreaterThan(5000);
  });
});
