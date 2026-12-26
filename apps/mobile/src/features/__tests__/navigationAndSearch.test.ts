import { describe, expect, it } from 'vitest';
import { parsePhotonFeature } from '../offline-regions/placeSearch';
import { parseOsrmRoute } from '../navigation/roadRouter';
import { computeLiveNavProgress } from '../navigation/liveNavProgress';
import { parseOsmRoadGraph } from '../offline-regions/osmRoadGraph';

describe('placeSearch - parsePhotonFeature', () => {
  it('parses a Photon GeoJSON feature with name, street, city, and coordinates', () => {
    const result = parsePhotonFeature(
      {
        geometry: { coordinates: [123.8854, 10.3157] },
        properties: {
          osm_id: 98765,
          name: 'Ayala Center Cebu',
          street: 'Cardinal Rosales Ave',
          city: 'Cebu City',
          country: 'Philippines',
          osm_value: 'mall',
        },
      },
      0,
    );

    expect(result).not.toBeNull();
    expect(result?.name).toBe('Ayala Center Cebu');
    expect(result?.subtitle).toContain('Cardinal Rosales Ave');
    expect(result?.subtitle).toContain('Cebu City');
    expect(result?.coords).toEqual({ latitude: 10.3157, longitude: 123.8854 });
    expect(result?.category).toBe('mall');
    expect(result?.source).toBe('online');
  });

  it('returns null when coordinates are missing or invalid', () => {
    expect(parsePhotonFeature({}, 0)).toBeNull();
    expect(
      parsePhotonFeature({ geometry: { coordinates: [NaN, 10] }, properties: { name: 'Bad' } }, 0),
    ).toBeNull();
  });
});

describe('roadRouter - parseOsrmRoute', () => {
  it('parses an OSRM route with real road geometry and street-name maneuvers', () => {
    const route = parseOsrmRoute(
      {
        code: 'Ok',
        routes: [
          {
            distance: 1420.4,
            duration: 960.2,
            geometry: {
              coordinates: [
                [123.88, 10.31],
                [123.885, 10.312],
                [123.89, 10.315],
              ],
            },
            legs: [
              {
                steps: [
                  {
                    distance: 600,
                    duration: 400,
                    name: 'Osmeña Blvd',
                    maneuver: { type: 'depart', location: [123.88, 10.31] },
                  },
                  {
                    distance: 820,
                    duration: 560,
                    name: 'Gorordo Ave',
                    maneuver: {
                      type: 'turn',
                      modifier: 'right',
                      location: [123.885, 10.312],
                    },
                  },
                  {
                    distance: 0,
                    duration: 0,
                    name: '',
                    maneuver: { type: 'arrive', location: [123.89, 10.315] },
                  },
                ],
              },
            ],
          },
        ],
      },
      'walking',
      'local_cebu_15km',
    );

    expect(route).not.toBeNull();
    expect(route?.distanceMeters).toBe(1420);
    expect(route?.durationSeconds).toBe(960);
    expect(route?.calculatedOffline).toBe(false);
    expect(route?.geometry).toHaveLength(3);
    expect(route?.geometry[0]).toEqual({ latitude: 10.31, longitude: 123.88 });
    expect(route?.maneuvers).toHaveLength(3);
    expect(route?.maneuvers[0]?.instruction).toBe('Head on Osmeña Blvd');
    expect(route?.maneuvers[1]?.instruction).toBe('Turn right onto Gorordo Ave');
    expect(route?.maneuvers[1]?.type).toBe('turn_right');
    expect(route?.maneuvers[2]?.instruction).toBe('Arrive at destination');
  });

  it('returns null when OSRM response has no routes', () => {
    expect(parseOsrmRoute({ code: 'NoRoute', routes: [] }, 'driving', 'r1')).toBeNull();
  });
});

describe('computeLiveNavProgress', () => {
  const sampleRoute = {
    id: 'r-live',
    profile: 'walking' as const,
    distanceMeters: 1000,
    durationSeconds: 600,
    calculatedOffline: true,
    regionId: 'local_test',
    engine: 'kip-local-graph' as const,
    isAlternative: false,
    calculatedAt: Date.now(),
    geometry: [
      { latitude: 10.3100, longitude: 123.8800 },
      { latitude: 10.3145, longitude: 123.8800 },
      { latitude: 10.3190, longitude: 123.8800 },
    ],
    maneuvers: [
      {
        index: 0,
        type: 'depart' as const,
        instruction: 'Head north on Main St',
        streetName: 'Main St',
        distanceMeters: 450,
        durationSeconds: 270,
        location: { latitude: 10.3100, longitude: 123.8800 },
        bearingAfter: 0,
      },
      {
        index: 1,
        type: 'turn_right' as const,
        instruction: 'Turn right onto Oak Ave',
        streetName: 'Oak Ave',
        distanceMeters: 550,
        durationSeconds: 330,
        location: { latitude: 10.3145, longitude: 123.8800 },
        bearingAfter: 90,
      },
    ],
  };

  it('shrinks remaining distance/ETA and advances maneuver mid-route', () => {
    const mid = computeLiveNavProgress(
      { latitude: 10.3148, longitude: 123.8800 },
      sampleRoute,
      'Park',
    );
    expect(mid.arrived).toBe(false);
    expect(mid.remainingDistanceMeters).toBeLessThan(600);
    expect(mid.remainingDurationSeconds).toBeLessThan(400);
    expect(mid.activeInstruction).toBe('Turn right onto Oak Ave');
  });

  it('detects arrival within 35 meters of destination', () => {
    const done = computeLiveNavProgress(
      { latitude: 10.3189, longitude: 123.8800 },
      sampleRoute,
      'Park',
    );
    expect(done.arrived).toBe(true);
    expect(done.remainingDistanceMeters).toBe(0);
    expect(done.activeInstruction).toBe('Arrived at Park');
  });
});

describe('parseOsmRoadGraph', () => {
  it('builds a bidirectional kip-graph-v1 road graph with street names from Overpass elements', () => {
    const graph = parseOsmRoadGraph(
      'local_cebu',
      { minLat: 10.30, minLng: 123.87, maxLat: 10.33, maxLng: 123.90 },
      {
        elements: [
          { type: 'node', id: 1, lat: 10.310, lon: 123.880 },
          { type: 'node', id: 2, lat: 10.312, lon: 123.880 },
          { type: 'node', id: 3, lat: 10.312, lon: 123.882 },
          {
            type: 'way',
            id: 100,
            nodes: [1, 2, 3],
            tags: { highway: 'residential', name: 'Osmeña Blvd' },
          },
        ],
      },
    );

    expect(graph).not.toBeNull();
    expect(graph?.format).toBe('kip-graph-v1');
    expect(graph?.nodes).toHaveLength(3);
    expect(graph?.edges).toHaveLength(4); // 2 segments * 2 directions
    expect(graph?.edges[0]?.streetName).toBe('Osmeña Blvd');
    expect(graph?.edges[0]?.allowedProfiles).toEqual(['walking', 'cycling', 'driving']);
  });
});
