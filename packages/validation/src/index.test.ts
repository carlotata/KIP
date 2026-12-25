import { describe, expect, it } from 'vitest';
import {
  aiToolArgsSchemas,
  arrivalConfigSchema,
  coordinatesSchema,
  registerAccountSchema,
} from './index.js';

describe('@kip/validation', () => {
  it('validates coordinates and rejects out-of-bounds values', () => {
    expect(coordinatesSchema.safeParse({ latitude: 37.7749, longitude: -122.4194 }).success).toBe(true);
    expect(coordinatesSchema.safeParse({ latitude: 91, longitude: 0 }).success).toBe(false);
    expect(coordinatesSchema.safeParse({ latitude: 0, longitude: -181 }).success).toBe(false);
  });

  it('enforces hysteresis on arrival config (exitRadius > enterRadius)', () => {
    expect(
      arrivalConfigSchema.safeParse({
        enterRadiusMeters: 25,
        exitRadiusMeters: 50,
        maxAccuracyMeters: 30,
        minConsecutiveFixes: 3,
        minDwellMs: 5000,
        maxDriftSpeedMps: 15,
      }).success,
    ).toBe(true);

    expect(
      arrivalConfigSchema.safeParse({
        enterRadiusMeters: 50,
        exitRadiusMeters: 40,
        maxAccuracyMeters: 30,
        minConsecutiveFixes: 3,
        minDwellMs: 5000,
        maxDriftSpeedMps: 15,
      }).success,
    ).toBe(false);
  });

  it('rejects unexpected arguments on strict AI tool schemas', () => {
    const res = aiToolArgsSchemas.get_current_location.safeParse({ sql: 'DROP TABLE users' });
    expect(res.success).toBe(false);
  });

  it('enforces strong passwords on registration', () => {
    expect(
      registerAccountSchema.safeParse({
        email: 'trail@example.com',
        username: 'kip_explorer',
        displayName: 'KIP Explorer',
        password: 'StrongPassword123',
      }).success,
    ).toBe(true);

    expect(
      registerAccountSchema.safeParse({
        email: 'trail@example.com',
        username: 'kip_explorer',
        displayName: 'KIP Explorer',
        password: 'weak',
      }).success,
    ).toBe(false);
  });
});
