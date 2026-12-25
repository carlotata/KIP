import { describe, expect, it } from 'vitest';
import type { GpsSample, PrivacyZone } from '@kip/shared-types';
import {
  ArrivalDetector,
  GpsTrackProcessor,
  applyPrivacyZones,
  decodePolyline,
  distanceToPolylineMeters,
  encodePolyline,
  haversineDistanceMeters,
} from './index.js';

function makeSample(overrides: Partial<GpsSample> & { timestamp: number }): GpsSample {
  return {
    latitude: 37.7749,
    longitude: -122.4194,
    altitude: 15,
    altitudeAccuracy: 5,
    accuracy: 8,
    speed: 1.4,
    heading: 0,
    ...overrides,
  };
}

describe('@kip/activity-core', () => {
  it('computes accurate Haversine distance and polyline round-trip', () => {
    const sf = { latitude: 37.7749, longitude: -122.4194 };
    const oak = { latitude: 37.8044, longitude: -122.2712 };
    const dist = haversineDistanceMeters(sf, oak);
    expect(dist).toBeGreaterThan(13_000);
    expect(dist).toBeLessThan(14_000);

    const encoded = encodePolyline([sf, oak]);
    const decoded = decodePolyline(encoded);
    expect(decoded).toHaveLength(2);
    expect(decoded[0]!.latitude).toBeCloseTo(sf.latitude, 4);
    expect(decoded[1]!.longitude).toBeCloseTo(oak.longitude, 4);
  });

  it('filters poor accuracy, duplicate timestamps, and implausible GPS jumps', () => {
    const start = 1_700_000_000_000;
    const tracker = new GpsTrackProcessor('walking', start);

    expect(tracker.ingest(makeSample({ timestamp: start })).accepted).toBe(true);
    // Poor accuracy rejected
    expect(tracker.ingest(makeSample({ timestamp: start + 1000, accuracy: 120 })).accepted).toBe(false);
    // Duplicate timestamp rejected
    expect(tracker.ingest(makeSample({ timestamp: start })).accepted).toBe(false);
    // Implausible jump (10 km in 2 seconds while walking) rejected
    expect(
      tracker.ingest(
        makeSample({ timestamp: start + 2000, latitude: 37.8649, longitude: -122.4194 }),
      ).accepted,
    ).toBe(false);
    // Realistic walk ~15m in 10 seconds accepted
    const good = tracker.ingest(
      makeSample({ timestamp: start + 10_000, latitude: 37.77504, longitude: -122.4194 }),
    );
    expect(good.accepted).toBe(true);

    const metrics = tracker.getMetrics(start + 10_000);
    expect(metrics.distanceMeters).toBeGreaterThan(12);
    expect(metrics.distanceMeters).toBeLessThan(20);
    expect(metrics.rejectedPointsCount).toBe(3);
  });

  it('recovers active recording cleanly after serialization/restart', () => {
    const start = 1_700_000_000_000;
    const tracker = new GpsTrackProcessor('running', start);
    tracker.ingest(makeSample({ timestamp: start, latitude: 37.7749, longitude: -122.4194 }));
    tracker.ingest(makeSample({ timestamp: start + 5000, latitude: 37.7751, longitude: -122.4194 }));

    const snapshot = tracker.serialize();
    const restored = new GpsTrackProcessor('running', start, {}, snapshot);
    restored.ingest(makeSample({ timestamp: start + 10000, latitude: 37.7753, longitude: -122.4194 }));

    const metrics = restored.getMetrics(start + 10000);
    expect(metrics.acceptedPointsCount).toBe(3);
    expect(metrics.distanceMeters).toBeGreaterThan(40);
  });

  it('prevents false arrival on single fix or poor accuracy, confirms after consecutive fixes + dwell, and applies hysteresis', () => {
    const dest = { latitude: 37.7750, longitude: -122.4194 };
    const detector = new ArrivalDetector(dest, {
      enterRadiusMeters: 25,
      exitRadiusMeters: 50,
      maxAccuracyMeters: 25,
      minConsecutiveFixes: 3,
      minDwellMs: 5000,
    });

    const t0 = 1_700_000_000_000;
    // Inaccurate fix inside radius must NOT confirm arrival
    const badAcc = detector.evaluate(
      makeSample({ timestamp: t0, latitude: dest.latitude, longitude: dest.longitude, accuracy: 80 }),
    );
    expect(badAcc.justArrived).toBe(false);
    expect(badAcc.state.rejectionReason).toContain('GPS accuracy');

    // Fix 1 inside radius -> confirming, not arrived
    const f1 = detector.evaluate(makeSample({ timestamp: t0 + 1000, latitude: dest.latitude, longitude: dest.longitude }));
    expect(f1.justArrived).toBe(false);
    expect(f1.state.phase).toBe('confirming');

    // Fix 2 inside radius (dwell 2s < 5s) -> still confirming
    const f2 = detector.evaluate(makeSample({ timestamp: t0 + 3000, latitude: dest.latitude, longitude: dest.longitude }));
    expect(f2.justArrived).toBe(false);

    // Fix 3 inside radius (dwell 6s >= 5s, 3 fixes) -> ARRIVED!
    const f3 = detector.evaluate(makeSample({ timestamp: t0 + 7000, latitude: dest.latitude, longitude: dest.longitude }));
    expect(f3.justArrived).toBe(true);
    expect(f3.state.phase).toBe('arrived');

    // Fix 4 still near destination (35m away, inside 50m exit hysteresis) -> stays arrived, no duplicate notification
    const f4 = detector.evaluate(makeSample({ timestamp: t0 + 12000, latitude: dest.latitude + 0.0003, longitude: dest.longitude }));
    expect(f4.justArrived).toBe(false);
    expect(f4.state.phase).toBe('arrived');
  });

  it('redacts start and end points inside PrivacyZones', () => {
    const homeZone: PrivacyZone = {
      id: 'pz-1',
      userId: 'u-1',
      name: 'Home',
      centerLat: 37.7749,
      centerLng: -122.4194,
      radiusMeters: 200,
      enabled: true,
      createdAt: 1,
      updatedAt: 1,
    };

    const route = [
      { latitude: 37.7749, longitude: -122.4194 }, // inside home
      { latitude: 37.7755, longitude: -122.4194 }, // inside home (~66m)
      { latitude: 37.7780, longitude: -122.4194 }, // outside (~345m)
      { latitude: 37.7810, longitude: -122.4194 }, // outside (~678m)
      { latitude: 37.7751, longitude: -122.4194 }, // back inside home
    ];

    const masked = applyPrivacyZones(route, [homeZone]);
    expect(masked).toHaveLength(2);
    expect(masked[0]!.latitude).toBe(37.7780);
    expect(masked[1]!.latitude).toBe(37.7810);
  });

  it('measures off-route distance to polyline accurately', () => {
    const line = [
      { latitude: 37.7749, longitude: -122.4194 },
      { latitude: 37.7749, longitude: -122.4094 },
    ];
    // Point ~111m north of the line
    const off = distanceToPolylineMeters({ latitude: 37.7759, longitude: -122.4144 }, line);
    expect(off.distanceMeters).toBeGreaterThan(100);
    expect(off.distanceMeters).toBeLessThan(125);
  });
});
