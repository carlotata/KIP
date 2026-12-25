import { z } from 'zod';

export const coordinatesSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
});

export const gpsSampleSchema = coordinatesSchema.extend({
  timestamp: z.number().int().positive(),
  altitude: z.number().finite().nullable(),
  altitudeAccuracy: z.number().finite().nonnegative().nullable(),
  accuracy: z.number().finite().nonnegative(),
  speed: z.number().finite().nonnegative().nullable(),
  heading: z.number().finite().min(0).max(360).nullable(),
});

export const activityTypeSchema = z.enum([
  'walking',
  'running',
  'cycling',
  'hiking',
  'outdoor',
]);

export const activityVisibilitySchema = z.enum(['private', 'followers', 'public']);

export const routingProfileSchema = z.enum(['walking', 'cycling', 'driving']);

export const arrivalConfigSchema = z
  .object({
    enterRadiusMeters: z.number().finite().min(5).max(500),
    exitRadiusMeters: z.number().finite().min(10).max(1000),
    maxAccuracyMeters: z.number().finite().min(5).max(200),
    minConsecutiveFixes: z.number().int().min(2).max(20),
    minDwellMs: z.number().int().min(1000).max(120000),
    maxDriftSpeedMps: z.number().finite().min(1).max(60),
  })
  .refine((cfg) => cfg.exitRadiusMeters > cfg.enterRadiusMeters, {
    message: 'exitRadiusMeters must be strictly greater than enterRadiusMeters for hysteresis',
  });

export const privacyZoneSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().trim().min(1).max(80),
  centerLat: z.number().finite().min(-90).max(90),
  centerLng: z.number().finite().min(-180).max(180),
  radiusMeters: z.number().finite().min(50).max(5000),
  enabled: z.boolean(),
});

export const registerAccountSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(30)
    .regex(/^[a-z0-9_]+$/, 'Username may contain only lowercase letters, numbers, and underscores'),
  displayName: z.string().trim().min(1).max(80),
  password: z
    .string()
    .min(12, 'Password must be at least 12 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[a-z]/, 'Password must include a lowercase letter')
    .regex(/[0-9]/, 'Password must include a number'),
});

export const loginAccountSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});

export const createActivityPayloadSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(120),
  type: activityTypeSchema,
  visibility: activityVisibilitySchema.default('private'),
  startedAt: z.number().int().positive(),
  endedAt: z.number().int().positive().nullable(),
  distanceMeters: z.number().finite().nonnegative().max(1_000_000),
  elapsedDurationMs: z.number().int().nonnegative(),
  movingDurationMs: z.number().int().nonnegative(),
  averageSpeedMps: z.number().finite().nonnegative().max(100),
  maxSpeedMps: z.number().finite().nonnegative().max(150),
  elevationGainMeters: z.number().finite().nonnegative().nullable(),
  elevationLossMeters: z.number().finite().nonnegative().nullable(),
  startLat: z.number().finite().min(-90).max(90).nullable(),
  startLng: z.number().finite().min(-180).max(180).nullable(),
  endLat: z.number().finite().min(-90).max(90).nullable(),
  endLng: z.number().finite().min(-180).max(180).nullable(),
  routePolyline: z.string().max(500_000).nullable(),
  notes: z.string().max(2000).nullable(),
  updatedAt: z.number().int().positive(),
  deletedAt: z.number().int().positive().nullable(),
  syncVersion: z.number().int().nonnegative(),
});

export const syncBatchSchema = z.object({
  checkpoint: z.string().max(128).nullable(),
  operations: z
    .array(
      z.object({
        idempotencyKey: z.string().uuid(),
        entityType: z.enum(['activity', 'saved_place', 'privacy_zone', 'profile']),
        entityId: z.string().min(1).max(128),
        operation: z.enum(['upsert', 'delete']),
        clientUpdatedAt: z.number().int().positive(),
        payload: z.record(z.unknown()),
      }),
    )
    .max(100),
});

// Narrowly scoped AI tool argument schemas — strictly forbids raw SQL, paths, or URLs
export const aiToolArgsSchemas = {
  get_current_location: z.object({}).strict(),
  get_active_navigation: z.object({}).strict(),
  get_destination_details: z
    .object({
      destinationId: z.string().min(1).max(128),
    })
    .strict(),
  get_activity_summary: z
    .object({
      activityId: z.string().min(1).max(128),
    })
    .strict(),
  get_recent_activities: z
    .object({
      limit: z.number().int().min(1).max(20).default(5),
      type: activityTypeSchema.optional(),
    })
    .strict(),
  get_weekly_statistics: z
    .object({
      weeksBack: z.number().int().min(0).max(12).default(0),
    })
    .strict(),
  search_downloaded_places: z
    .object({
      query: z.string().trim().min(1).max(80),
      limit: z.number().int().min(1).max(15).default(5),
    })
    .strict(),
  get_offline_region_status: z
    .object({
      regionId: z.string().min(1).max(128).optional(),
    })
    .strict(),
} as const;
