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

  it('adds start and end legs from the real position to the road graph', async () => {
    const router = new KipLocalGraphRouter(sampleGraph);
    const origin = { latitude: 37.7700, longitude: -122.4560 };
    const destination = { latitude: 37.7740, longitude: -122.4490 };
    const routes = await router.calculateRoutes(origin, destination, { profile: 'walking' });
    const route = routes[0]!;

    expect(route.geometry[0]).toEqual(origin);
    expect(route.geometry[route.geometry.length - 1]).toEqual(destination);
    expect(route.startConnectorMeters).toBeGreaterThan(1);
    expect(route.endConnectorMeters).toBeGreaterThan(1);
    expect(route.distanceMeters).toBeGreaterThan(885);
    const maneuverSum = route.maneuvers.reduce((sum, m) => sum + m.distanceMeters, 0);
    expect(Math.abs(maneuverSum - route.distanceMeters)).toBeLessThanOrEqual(3);
  });

  it('snaps walking routes to a usable walking node, not to a driving-only node', async () => {
    const mixedGraph: OfflineRoutingGraph = {
      format: 'kip-graph-v1',
      regionId: 'mixed',
      version: 'test',
      attribution: '© OpenStreetMap contributors',
      bbox: { minLat: 37.76, minLng: -122.46, maxLat: 37.78, maxLng: -122.44 },
      supportedProfiles: ['walking', 'driving'],
      nodes: [
        { id: 'M1', latitude: 37.7700, longitude: -122.4550 },
        { id: 'M2', latitude: 37.7700, longitude: -122.4500 },
        { id: 'W1', latitude: 37.7701, longitude: -122.4550 },
        { id: 'W2', latitude: 37.7701, longitude: -122.4500 },
      ],
      edges: [
        { id: 'm1', from: 'M1', to: 'M2', distanceMeters: 440, streetName: 'Motorway', allowedProfiles: ['driving'] },
        { id: 'm2', from: 'M2', to: 'M1', distanceMeters: 440, streetName: 'Motorway', allowedProfiles: ['driving'] },
        { id: 'w1', from: 'W1', to: 'W2', distanceMeters: 440, streetName: 'Footpath', allowedProfiles: ['walking'] },
        { id: 'w2', from: 'W2', to: 'W1', distanceMeters: 440, streetName: 'Footpath', allowedProfiles: ['walking'] },
      ],
    };
    const router = new KipLocalGraphRouter(mixedGraph);
    const routes = await router.calculateRoutes(
      { latitude: 37.7700, longitude: -122.4550 },
      { latitude: 37.7700, longitude: -122.4500 },
      { profile: 'walking' },
    );
    const route = routes[0]!;

    expect(route.maneuvers[0]?.streetName).toBe('Footpath');
    expect(route.geometry.some((p) => p.latitude === 37.7701)).toBe(true);
  });

  it('does not flag a position on the connector leg as off-route', () => {
    const geom = [
      { latitude: 37.7700, longitude: -122.4600 },
      { latitude: 37.7700, longitude: -122.4550 },
      { latitude: 37.7700, longitude: -122.4500 },
    ];
    const pos = { latitude: 37.7710, longitude: -122.4560 };
    const withConnector = evaluateRouteProgress(pos, geom, 35, { skipStartConnector: true });
    const withoutConnector = evaluateRouteProgress(pos, geom, 35);
    expect(withConnector.isOffRoute).toBe(false);
    expect(withoutConnector.isOffRoute).toBe(true);
  });
});
