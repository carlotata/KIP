import {
  sqliteTable,
  text,
  integer,
  real,
  index,
} from 'drizzle-orm/sqlite-core';

// 1. User
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email'),
  isGuest: integer('is_guest', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

// 2. Profile
export const profiles = sqliteTable('profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  username: text('username').notNull(),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  bio: text('bio'),
  defaultVisibility: text('default_visibility').notNull().default('private'),
  updatedAt: integer('updated_at').notNull(),
});

// 3. Activity
export const activities = sqliteTable(
  'activities',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    type: text('type').notNull(),
    status: text('status').notNull(),
    visibility: text('visibility').notNull().default('private'),
    startedAt: integer('started_at').notNull(),
    endedAt: integer('ended_at'),
    distanceMeters: real('distance_meters').notNull().default(0),
    elapsedDurationMs: integer('elapsed_duration_ms').notNull().default(0),
    movingDurationMs: integer('moving_duration_ms').notNull().default(0),
    averageSpeedMps: real('average_speed_mps').notNull().default(0),
    maxSpeedMps: real('max_speed_mps').notNull().default(0),
    elevationGainMeters: real('elevation_gain_meters'),
    elevationLossMeters: real('elevation_loss_meters'),
    startLat: real('start_lat'),
    startLng: real('start_lng'),
    endLat: real('end_lat'),
    endLng: real('end_lng'),
    destinationId: text('destination_id'),
    arrivedAtDestination: integer('arrived_at_destination', { mode: 'boolean' })
      .notNull()
      .default(false),
    routePolyline: text('route_polyline'),
    trackerSnapshotJson: text('tracker_snapshot_json'),
    notes: text('notes'),
    updatedAt: integer('updated_at').notNull(),
    deletedAt: integer('deleted_at'),
    syncVersion: integer('sync_version').notNull().default(1),
  },
  (table) => [
    index('idx_activities_started_at').on(table.startedAt),
    index('idx_activities_status').on(table.status),
  ],
);

// 4. ActivityPoint (incremental GPS persistence)
export const activityPoints = sqliteTable(
  'activity_points',
  {
    id: text('id').primaryKey(),
    activityId: text('activity_id')
      .notNull()
      .references(() => activities.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    latitude: real('latitude').notNull(),
    longitude: real('longitude').notNull(),
    altitude: real('altitude'),
    accuracy: real('accuracy').notNull(),
    speed: real('speed'),
    heading: real('heading'),
    recordedAt: integer('recorded_at').notNull(),
  },
  (table) => [
    index('idx_activity_points_activity_seq').on(table.activityId, table.seq),
  ],
);

// 5. Destination
export const destinations = sqliteTable('destinations', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  address: text('address'),
  latitude: real('latitude').notNull(),
  longitude: real('longitude').notNull(),
  regionId: text('region_id'),
  source: text('source').notNull(),
  availableOffline: integer('available_offline', { mode: 'boolean' })
    .notNull()
    .default(false),
  createdAt: integer('created_at').notNull(),
});

// 6. SavedPlace
export const savedPlaces = sqliteTable('saved_places', {
  id: text('id').primaryKey(),
  userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  label: text('label').notNull().default('favorite'),
  latitude: real('latitude').notNull(),
  longitude: real('longitude').notNull(),
  address: text('address'),
  notes: text('notes'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  deletedAt: integer('deleted_at'),
});

// 7. OfflineRegion
export const offlineRegions = sqliteTable('offline_regions', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  countryCode: text('country_code').notNull(),
  description: text('description').notNull(),
  minLat: real('min_lat').notNull(),
  minLng: real('min_lng').notNull(),
  maxLat: real('max_lat').notNull(),
  maxLng: real('max_lng').notNull(),
  attribution: text('attribution').notNull(),
  license: text('license').notNull(),
  version: text('version').notNull(),
  supportedModesJson: text('supported_modes_json').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

// 8. OfflineResource (independent status per map_tiles, routing_graph, search_index, elevation_dem)
export const offlineResources = sqliteTable(
  'offline_resources',
  {
    id: text('id').primaryKey(),
    regionId: text('region_id')
      .notNull()
      .references(() => offlineRegions.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    version: text('version').notNull(),
    format: text('format').notNull(),
    downloadUrl: text('download_url').notNull(),
    localPath: text('local_path'),
    expectedBytes: integer('expected_bytes').notNull(),
    downloadedBytes: integer('downloaded_bytes').notNull().default(0),
    expectedSha256: text('expected_sha256').notNull(),
    verifiedSha256: text('verified_sha256'),
    status: text('status').notNull().default('not_downloaded'),
    errorMessage: text('error_message'),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('idx_offline_resources_region').on(table.regionId)],
);

// 9. AIModel
export const aiModels = sqliteTable('ai_models', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  family: text('family').notNull(),
  quantization: text('quantization').notNull(),
  parameterCountB: real('parameter_count_b').notNull(),
  fileSizeBytes: integer('file_size_bytes').notNull(),
  minRamMb: integer('min_ram_mb').notNull(),
  recommendedRamMb: integer('recommended_ram_mb').notNull(),
  contextLength: integer('context_length').notNull(),
  downloadUrl: text('download_url').notNull(),
  expectedSha256: text('expected_sha256').notNull(),
  license: text('license').notNull(),
  version: text('version').notNull(),
  localPath: text('local_path'),
  status: text('status').notNull().default('available'),
  downloadedBytes: integer('downloaded_bytes').notNull().default(0),
  updatedAt: integer('updated_at').notNull(),
});

// 10. Conversation
export const conversations = sqliteTable('conversations', {
  id: text('id').primaryKey(),
  userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

// 11. Message
export const messages = sqliteTable(
  'messages',
  {
    id: text('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    content: text('content').notNull(),
    toolCallsJson: text('tool_calls_json').notNull().default('[]'),
    modelId: text('model_id'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_messages_conv').on(table.conversationId, table.createdAt)],
);

// 12. Achievement
export const achievements = sqliteTable('achievements', {
  id: text('id').primaryKey(),
  userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
  code: text('code').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  unlockedAt: integer('unlocked_at').notNull(),
});

// 13. Follow (cached social graph)
export const follows = sqliteTable('follows', {
  id: text('id').primaryKey(),
  followerId: text('follower_id').notNull(),
  followingId: text('following_id').notNull(),
  createdAt: integer('created_at').notNull(),
});

// 14. ActivityReaction
export const activityReactions = sqliteTable('activity_reactions', {
  id: text('id').primaryKey(),
  activityId: text('activity_id')
    .notNull()
    .references(() => activities.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull(),
  kind: text('kind').notNull(),
  createdAt: integer('created_at').notNull(),
});

// 15. ActivityComment
export const activityComments = sqliteTable('activity_comments', {
  id: text('id').primaryKey(),
  activityId: text('activity_id')
    .notNull()
    .references(() => activities.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull(),
  body: text('body').notNull(),
  createdAt: integer('created_at').notNull(),
  deletedAt: integer('deleted_at'),
});

// 16. SyncOperation (transactional outbox)
export const syncOperations = sqliteTable(
  'sync_operations',
  {
    id: text('id').primaryKey(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    operation: text('operation').notNull(),
    payloadJson: text('payload_json').notNull(),
    status: text('status').notNull().default('pending'),
    retryCount: integer('retry_count').notNull().default(0),
    nextRetryAt: integer('next_retry_at'),
    lastError: text('last_error'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [index('idx_sync_ops_status_retry').on(table.status, table.nextRetryAt)],
);

// 17. PrivacyZone
export const privacyZones = sqliteTable('privacy_zones', {
  id: text('id').primaryKey(),
  userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  centerLat: real('center_lat').notNull(),
  centerLng: real('center_lng').notNull(),
  radiusMeters: real('radius_meters').notNull(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

// 18. AppSettings
export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  valueJson: text('value_json').notNull(),
  updatedAt: integer('updated_at').notNull(),
});
