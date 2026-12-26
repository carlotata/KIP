import { describe, expect, it } from 'vitest';
import { parsePhotonFeature } from '../offline-regions/placeSearch';
import { parseOsrmRoute } from '../navigation/roadRouter';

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
