import { describe, expect, it } from 'vitest';
import {
  KipLocalGraphRouter,
  OfflineRoutingError,
  evaluateRouteProgress,
  type OfflineRoutingGraph,
} from './index.js';

const sampleGraph: OfflineRoutingGraph = {
  format: 'kip-graph-v1',
  regionId: 'demo-sf-park',
  version: '2026.1',
  attribution: '© OpenStreetMap contributors',
  bbox: { minLat: 37.76, minLng: -122.46, maxLat: 37.78, maxLng: -122.44 },
  supportedProfiles: ['walking', 'cycling'],
  nodes: [
    { id: 'A', latitude: 37.7700, longitude: -122.4550 },
    { id: 'B', latitude: 37.7700, longitude: -122.4500 }, // East of A
    { id: 'C', latitude: 37.7740, longitude: -122.4500 }, // North of B (left turn from E)
    { id: 'D', latitude: 37.7740, longitude: -122.4550 }, // North of A (alternate path)
  ],
  edges: [
    { id: 'e1', from: 'A', to: 'B', distanceMeters: 440, streetName: 'Oak Trail', allowedProfiles: ['walking', 'cycling'] },
    { id: 'e2', from: 'B', to: 'C', distanceMeters: 445, streetName: 'Pine Path', allowedProfiles: ['walking', 'cycling'] },
    { id: 'e3', from: 'A', to: 'D', distanceMeters: 460, streetName: 'Cedar Walk', allowedProfiles: ['walking'] },
    { id: 'e4', from: 'D', to: 'C', distanceMeters: 455, streetName: 'Ridge Lane', allowedProfiles: ['walking'] },
  ],
};

describe('@kip/routing-core', () => {
  it('calculates offline walking route with turn-by-turn maneuvers and an alternative', async () => {
    const router = new KipLocalGraphRouter(sampleGraph);
    const routes = await router.calculateRoutes(
      { latitude: 37.7700, longitude: -122.4550 },
      { latitude: 37.7740, longitude: -122.4500 },
      { profile: 'walking', maxAlternatives: 1 },
    );

    expect(routes.length).toBe(2);
    expect(routes[0]!.calculatedOffline).toBe(true);
    expect(routes[0]!.distanceMeters).toBe(885);
    expect(routes[0]!.maneuvers.some((m) => m.type === 'turn_left')).toBe(true);
    expect(routes[1]!.isAlternative).toBe(true);
    expect(routes[1]!.distanceMeters).toBe(915);
  });

  it('respects mode-specific edges (cycling excludes walking-only edges)', async () => {
    const router = new KipLocalGraphRouter(sampleGraph);
    const routes = await router.calculateRoutes(
      { latitude: 37.7700, longitude: -122.4550 },
      { latitude: 37.7740, longitude: -122.4500 },
      { profile: 'cycling', maxAlternatives: 1 },
    );
    expect(routes).toHaveLength(1);
    expect(routes[0]!.distanceMeters).toBe(885);
  });

  it('throws UNSUPPORTED_TRAVEL_MODE instead of faking unsupported driving routes', async () => {
    const router = new KipLocalGraphRouter(sampleGraph);
    await expect(
      router.calculateRoutes(
        { latitude: 37.7700, longitude: -122.4550 },
        { latitude: 37.7740, longitude: -122.4500 },
        { profile: 'driving' },
      ),
    ).rejects.toThrowError(OfflineRoutingError);
  });

  it('throws OUT_OF_REGION_BOUNDS when destination is outside downloaded region', async () => {
    const router = new KipLocalGraphRouter(sampleGraph);
    await expect(
      router.calculateRoutes(
        { latitude: 37.7700, longitude: -122.4550 },
        { latitude: 40.7128, longitude: -74.006 },
        { profile: 'walking' },
      ),
    ).rejects.toMatchObject({ code: 'OUT_OF_REGION_BOUNDS' });
  });

  it('detects off-route deviation and computes remaining distance', () => {
    const geom = [
      { latitude: 37.7700, longitude: -122.4550 },
      { latitude: 37.7700, longitude: -122.4500 },
    ];
    const onRoute = evaluateRouteProgress({ latitude: 37.7700, longitude: -122.4525 }, geom, 35);
    expect(onRoute.isOffRoute).toBe(false);
    expect(onRoute.remainingDistanceMeters).toBeGreaterThan(200);

    const offRoute = evaluateRouteProgress({ latitude: 37.7710, longitude: -122.4525 }, geom, 35);
    expect(offRoute.isOffRoute).toBe(true);
    expect(offRoute.distanceFromRouteMeters).toBeGreaterThan(100);
  });
});
