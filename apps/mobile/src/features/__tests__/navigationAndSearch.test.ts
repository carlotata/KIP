import { describe, expect, it } from 'vitest';
import {
  buildGoogleMapsUrl,
  buildOverpassPlacesQuery,
  extractGoogleMapsCoordsFromHtml,
  matchesOfflinePlaceQuery,
  parseOverpassPlaces,
  parsePhotonFeature,
  rankAndDedupePlaceResults,
  rankOfflinePlaceMatches,
  type PlaceSearchResult,
} from '../offline-regions/placeSearch';
import { computeLiveNavProgress } from '../navigation/liveNavProgress';
import {
  buildOverpassRoadQuery,
  classifyRoutingGraph,
  describeRoutingGraphType,
  isPackRouteReady,
  parseOsmRoadGraph,
} from '../offline-regions/osmRoadGraph';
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

  it('tolerates small typos in offline queries', () => {
    expect(matchesOfflinePlaceQuery('Osmena Boulevard', 'Cebu City', 'osmenia blvd')).toBe(true);
    expect(matchesOfflinePlaceQuery('Ayala Center Cebu', 'Cebu City', 'ayla center')).toBe(true);
    expect(matchesOfflinePlaceQuery('Ayala Center Cebu', 'Cebu City', 'zzzzqqq')).toBe(false);
    expect(matchesOfflinePlaceQuery("Mark's Hardware", 'Cebu City', 'park')).toBe(false);
  });

  it('matches alternate names stored with the offline place', () => {
    expect(
      matchesOfflinePlaceQuery('SM City Cebu', 'Cebu City', 'supermarket', ['SM Supermarket']),
    ).toBe(true);
    expect(
      matchesOfflinePlaceQuery('Cebu IT Park', 'Cebu City', 'i.t. park', ['I.T. Park']),
    ).toBe(true);
    expect(matchesOfflinePlaceQuery('SM City Cebu', 'Cebu City', 'manila', ['SM Supermarket'])).toBe(
      false,
    );
  });
});

describe('placeSearch - offline ranking and pack data', () => {
  it('ranks a strong relevance match above a nearer weak match, then breaks ties by distance', () => {
    const origin = { latitude: 10.3157, longitude: 123.8854 };
    const items = [
      {
        id: 'near_weak',
        name: 'Ayala Mall',
        subtitle: 'Cebu City',
        coords: { latitude: 10.316, longitude: 123.8858 },
      },
      {
        id: 'far_exact',
        name: 'Ayala Center Cebu',
        subtitle: 'Cebu Business Park, Cebu City',
        coords: { latitude: 10.345, longitude: 123.905 },
      },
    ];

    const ranked = rankOfflinePlaceMatches(items, 'ayala cebu', origin);
    expect(ranked.map((r) => r.id)).toEqual(['far_exact', 'near_weak']);
  });

  it('ranks offline places by distance when the query is empty', () => {
    const origin = { latitude: 10.3157, longitude: 123.8854 };
    const items = [
      {
        id: 'far',
        name: 'Far Place',
        subtitle: 'Cebu City',
        coords: { latitude: 10.4, longitude: 123.95 },
      },
      {
        id: 'near',
        name: 'Near Place',
        subtitle: 'Cebu City',
        coords: { latitude: 10.316, longitude: 123.8858 },
      },
    ];

    expect(rankOfflinePlaceMatches(items, '', origin).map((r) => r.id)).toEqual(['near', 'far']);
  });

  it('builds an Overpass query that covers more place types and more results per pack', () => {
    const query = buildOverpassPlacesQuery({
      minLat: 10.2,
      minLng: 123.8,
      maxLat: 10.4,
      maxLng: 124.0,
    });
    expect(query).toContain('nwr["name"]["amenity"]');
    expect(query).toContain('highway"="bus_stop"');
    expect(query).toContain('historic');
    expect(query).not.toContain('out center 250');
    const limitMatch = query.match(/out center (\d+)/);
    expect(limitMatch ? Number(limitMatch[1]) : 0).toBeGreaterThanOrEqual(1000);
  });

  it('parses Overpass elements with alternate names, addresses and deduped duplicates', () => {
    const places = parseOverpassPlaces(
      [
        {
          id: 1,
          lat: 10.31,
          lon: 123.88,
          tags: {
            name: 'Osmeña Boulevard',
            alt_name: 'Osmena Boulevard;Mango Avenue',
            old_name: 'Jones Avenue',
            highway: 'primary',
            'addr:street': 'Osmeña Boulevard',
          },
        },
        {
          id: 2,
          center: { lat: 10.315, lon: 123.885 },
          tags: {
            name: 'Chong Hua Hospital',
            brand: 'Chong Hua',
            amenity: 'hospital',
            'addr:housenumber': '1',
            'addr:street': 'Don Mariano Cui St',
          },
        },
        {
          id: 3,
          lat: 10.32,
          lon: 123.89,
          tags: { name: '  ', amenity: 'cafe' },
        },
        {
          id: 4,
          lat: 10.3101,
          lon: 123.8801,
          tags: { name: 'Osmeña Boulevard', alt_name: 'Osmena Blvd', amenity: 'school' },
        },
      ],
      'local_cebu',
      'Cebu City',
    );

    expect(places).toHaveLength(2);
    const blvd = places[0];
    expect(blvd?.name).toBe('Osmeña Boulevard');
    expect(blvd?.altNames).toEqual(
      expect.arrayContaining(['Osmena Boulevard', 'Mango Avenue', 'Jones Avenue', 'Osmena Blvd']),
    );
    expect(blvd?.address).toBe('Osmeña Boulevard');
    expect(blvd?.source).toBe('offline_index');

    const hospital = places[1];
    expect(hospital?.category).toBe('hospital');
    expect(hospital?.altNames).toContain('Chong Hua');
    expect(hospital?.address).toBe('1 Don Mariano Cui St');
  });

  it('keeps same-named places that are far apart and keeps alt names from later duplicates', () => {
    const places = parseOverpassPlaces(
      [
        { id: 1, lat: 10.31, lon: 123.88, tags: { name: 'Mercury Drug', shop: 'chemist' } },
        { id: 2, lat: 10.45, lon: 124.05, tags: { name: 'Mercury Drug', shop: 'chemist' } },
        { id: 3, lat: 10.3101, lon: 123.8801, tags: { name: 'Mercury Drug', alt_name: 'Mercury' } },
      ],
      'local_cebu',
      'Cebu City',
    );

    expect(places).toHaveLength(2);
    expect(places[0]?.altNames).toContain('Mercury');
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

  it('tells a real road graph from an old fallback grid and a missing graph', () => {
    expect(classifyRoutingGraph({ format: 'kip-graph-v1', version: 'osm-overpass-v1', nodes: [{}], edges: [{}] })).toBe('real_roads');
    expect(classifyRoutingGraph({ format: 'kip-graph-v1', version: '1.0.0', nodes: [{}], edges: [{}] })).toBe('fallback_grid');
    expect(classifyRoutingGraph(null)).toBe('missing');
    expect(classifyRoutingGraph({ format: 'other' })).toBe('missing');

    expect(describeRoutingGraphType('real_roads')).toBe('Real roads');
    expect(describeRoutingGraphType('fallback_grid')).toBe('Rough estimates (fallback grid)');
    expect(describeRoutingGraphType('missing')).toBe('No road data');
  });

  it('marks a pack ready to route only when it has real roads', () => {
    expect(isPackRouteReady(true, 'real_roads')).toBe(true);
    expect(isPackRouteReady(false, 'real_roads')).toBe(false);
    expect(isPackRouteReady(true, 'fallback_grid')).toBe(false);
    expect(isPackRouteReady(true, 'missing')).toBe(false);
    // While the graph type is still loading, keep the saved flag.
    expect(isPackRouteReady(true, undefined)).toBe(true);
    expect(isPackRouteReady(false, undefined)).toBe(false);
  });

  it('keeps local roads and footpaths in the Overpass query for large areas', () => {
    const query = buildOverpassRoadQuery({
      minLat: 10.0,
      minLng: 123.0,
      maxLat: 11.0,
      maxLng: 124.0,
    });
    expect(query).toContain('residential');
    expect(query).toContain('footway');
    expect(query).toContain('steps');
  });

  it('drops a whole road when the node budget is full instead of cutting it in half', () => {
    const graph = parseOsmRoadGraph(
      'local_cap',
      { minLat: 10.30, minLng: 123.87, maxLat: 10.33, maxLng: 123.90 },
      {
        elements: [
          { type: 'node', id: 1, lat: 10.310, lon: 123.880 },
          { type: 'node', id: 2, lat: 10.312, lon: 123.880 },
          { type: 'node', id: 3, lat: 10.314, lon: 123.880 },
          { type: 'node', id: 4, lat: 10.316, lon: 123.880 },
          { type: 'node', id: 5, lat: 10.318, lon: 123.880 },
          {
            type: 'way',
            id: 100,
            nodes: [1, 2, 3],
            tags: { highway: 'residential', name: 'Kept St' },
          },
          {
            type: 'way',
            id: 200,
            nodes: [4, 5],
            tags: { highway: 'residential', name: 'Dropped St' },
          },
        ],
      },
      3,
    );

    expect(graph).not.toBeNull();
    expect(graph?.nodes).toHaveLength(3);
    expect(graph?.edges).toHaveLength(4);
    expect(
      graph?.edges.every((e) => e.from !== 'n_4' && e.to !== 'n_4' && e.from !== 'n_5' && e.to !== 'n_5'),
    ).toBe(true);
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
