import { describe, expect, it } from 'vitest';
import {
  buildGoogleMapsUrl,
  extractGoogleMapsCoordsFromHtml,
  matchesOfflinePlaceQuery,
  parsePhotonFeature,
  rankAndDedupePlaceResults,
  type PlaceSearchResult,
} from '../offline-regions/placeSearch';
import { parseOsrmRoute } from '../navigation/roadRouter';
import { computeLiveNavProgress } from '../navigation/liveNavProgress';
import { parseOsmRoadGraph } from '../offline-regions/osmRoadGraph';
import { buildActivityGpx } from '../tracking/gpxExport';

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

describe('placeSearch - accuracy helpers and Google Maps URL', () => {
  it('builds a standard Google Maps pin URL from coordinates', () => {
    expect(buildGoogleMapsUrl({ latitude: 10.3157, longitude: 123.8854 })).toBe(
      'https://www.google.com/maps/search/?api=1&query=10.315700,123.885400',
    );
  });

  it('extracts coordinates and clean place name from Google Maps HTML when redirect URL omits @lat,lng', () => {
    const resolvedUrl =
      'https://www.google.com/maps/place/F823%2BCMC+Talisay+Elementary+School,+Santander,+6026+Cebu/data=!4m2!3m1!1s0x33ab76c508bbfa43:0x1c7bcb8b755eb159';
    const html =
      '<meta content="https://maps.google.com/maps/api/staticmap?center=10.2989824%2C124.0039424&amp;zoom=15" property="og:image">';

    const parsed = extractGoogleMapsCoordsFromHtml(html, resolvedUrl);
    expect(parsed).toEqual({
      coords: { latitude: 10.29898, longitude: 124.00394 },
      name: 'Talisay Elementary School, Santander, 6026 Cebu',
    });
  });

  it('ranks closer and better-matching places above far-away duplicates and dedupes Photon + Nominatim hits', () => {
    const biasCenter = { latitude: 10.3157, longitude: 123.8854 };
    const hits: PlaceSearchResult[] = [
      {
        id: 'photon_far',
        name: 'Ayala Mall',
        subtitle: 'Manila, Philippines',
        coords: { latitude: 14.5547, longitude: 121.0244 },
        category: 'mall',
        source: 'online',
      },
      {
        id: 'photon_near',
        name: 'Ayala Center Cebu',
        subtitle: 'Cebu City, Philippines',
        coords: { latitude: 10.3181, longitude: 123.905 },
        category: 'mall',
        source: 'online',
      },
      {
        id: 'nom_near_dup',
        name: 'Ayala Center Cebu',
        subtitle: 'Cebu Business Park, Cebu City',
        coords: { latitude: 10.31812, longitude: 123.90502 },
        category: 'mall',
        source: 'online',
      },
    ];

    const ranked = rankAndDedupePlaceResults(hits, 'ayala cebu', biasCenter, 6);
    expect(ranked).toHaveLength(2);
    expect(ranked[0]?.id).toBe('photon_near');
    expect(ranked[1]?.id).toBe('photon_far');
  });

  it('matches offline places across non-contiguous tokens and common street abbreviations', () => {
    expect(matchesOfflinePlaceQuery('SM City Cebu', 'North Reclamation Area', 'sm cebu')).toBe(
      true,
    );
    expect(
      matchesOfflinePlaceQuery('Osmena Boulevard', 'Cebu City', 'osmena blvd'),
    ).toBe(true);
    expect(
      matchesOfflinePlaceQuery('Barangay Lahug Hall', 'Cebu City', 'brgy lahug'),
    ).toBe(true);
    expect(matchesOfflinePlaceQuery('Ayala Center Cebu', 'Cebu City', 'manila')).toBe(false);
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
    expect(route?.durationSeconds).toBe(1052);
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

describe('buildActivityGpx', () => {
  it('generates valid GPX 1.1 XML with escaped title and trackpoints', () => {
    const gpx = buildActivityGpx({
      id: 'act_1',
      userId: null,
      title: 'Cebu & Mactan Run',
      type: 'running',
      status: 'completed',
      visibility: 'private',
      startedAt: Date.UTC(2026, 0, 1, 8, 0, 0),
      endedAt: Date.UTC(2026, 0, 1, 8, 30, 0),
      distanceMeters: 5000,
      elapsedDurationMs: 1_800_000,
      movingDurationMs: 1_750_000,
      averageSpeedMps: 2.8,
      maxSpeedMps: 3.5,
      elevationGainMeters: 40,
      elevationLossMeters: 35,
      startLat: 10.31,
      startLng: 123.88,
      endLat: 10.32,
      endLng: 123.89,
      destinationId: null,
      arrivedAtDestination: false,
      routePolyline: null,
      notes: null,
      updatedAt: Date.now(),
      deletedAt: null,
      syncVersion: 1,
    });

    expect(gpx).toContain('<gpx version="1.1"');
    expect(gpx).toContain('<name>Cebu &amp; Mactan Run</name>');
    expect(gpx).toContain('lat="10.310000" lon="123.880000"');
    expect(gpx).toContain('lat="10.320000" lon="123.890000"');
  });
});
