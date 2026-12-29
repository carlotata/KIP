export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface GpsSample extends Coordinates {
  timestamp: number; // Unix epoch ms
  altitude: number | null;
  altitudeAccuracy: number | null;
  accuracy: number; // Horizontal accuracy in meters
  speed: number | null; // m/s
  heading: number | null; // degrees 0-360
}

export type ActivityType = 'walking' | 'running' | 'cycling' | 'hiking' | 'outdoor';

export type ActivityStatus = 'recording' | 'paused' | 'completed' | 'abandoned';

export type ActivityVisibility = 'private' | 'followers' | 'public';

export interface ActivitySummaryMetrics {
  distanceMeters: number;
  elapsedDurationMs: number;
  movingDurationMs: number;
  averageSpeedMps: number;
  maxSpeedMps: number;
  elevationGainMeters: number | null;
  elevationLossMeters: number | null;
  acceptedPointsCount: number;
  rejectedPointsCount: number;
}

export interface ActivityRecord {
  id: string;
  userId: string | null; // null in Guest Mode
  title: string;
  type: ActivityType;
  status: ActivityStatus;
  visibility: ActivityVisibility;
  startedAt: number;
  endedAt: number | null;
  distanceMeters: number;
  elapsedDurationMs: number;
  movingDurationMs: number;
  averageSpeedMps: number;
  maxSpeedMps: number;
  elevationGainMeters: number | null;
  elevationLossMeters: number | null;
  startLat: number | null;
  startLng: number | null;
  endLat: number | null;
  endLng: number | null;
  destinationId: string | null;
  arrivedAtDestination: boolean;
  routePolyline: string | null; // Encoded polyline or GeoJSON coordinates
  notes: string | null;
  updatedAt: number;
  deletedAt: number | null;
  syncVersion: number;
}

export interface ActivityPointRecord {
  id: string;
  activityId: string;
  seq: number;
  latitude: number;
  longitude: number;
  altitude: number | null;
  accuracy: number;
  speed: number | null;
  heading: number | null;
  recordedAt: number;
}

export interface BoundingBox {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

export type OfflineResourceType =
  | 'map_tiles'
  | 'routing_graph'
  | 'search_index'
  | 'elevation_dem';

export type OfflineResourceStatus =
  | 'not_downloaded'
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'ready'
  | 'failed'
  | 'corrupted';

export interface OfflineResource {
  id: string;
  regionId: string;
  type: OfflineResourceType;
  version: string;
  format: string; // e.g. 'pmtiles' | 'mbtiles' | 'kip-graph-v1' | 'valhalla-tar' | 'sqlite-fts'
  downloadUrl: string;
  localPath: string | null;
  expectedBytes: number;
  downloadedBytes: number;
  expectedSha256: string;
  verifiedSha256: string | null;
  status: OfflineResourceStatus;
  errorMessage: string | null;
  updatedAt: number;
}

export interface OfflineRegion {
  id: string;
  name: string;
  countryCode: string;
  description: string;
  bbox: BoundingBox;
  attribution: string;
  license: string;
  version: string;
  supportedRoutingModes: RoutingProfile[];
  resources: OfflineResource[];
  /**
   * True ONLY when BOTH map_tiles AND routing_graph are verified and ready.
   * Map tiles alone MUST NEVER mark a region navigationReady.
   */
  navigationReady: boolean;
  mapReady: boolean;
  searchReady: boolean;
  totalBytes: number;
  downloadedBytes: number;
  updatedAt: number;
}

export type RoutingProfile = 'walking' | 'cycling' | 'driving';

export type ManeuverType =
  | 'depart'
  | 'continue'
  | 'turn_slight_left'
  | 'turn_left'
  | 'turn_sharp_left'
  | 'turn_slight_right'
  | 'turn_right'
  | 'turn_sharp_right'
  | 'u_turn'
  | 'arrive';

export interface RouteManeuver {
  index: number;
  type: ManeuverType;
  instruction: string;
  streetName: string | null;
  distanceMeters: number;
  durationSeconds: number;
  location: Coordinates;
  bearingAfter: number;
}

export interface RouteResult {
  id: string;
  profile: RoutingProfile;
  regionId: string;
  engine: 'kip-local-graph' | 'valhalla-native';
  distanceMeters: number;
  durationSeconds: number;
  geometry: Coordinates[];
  maneuvers: RouteManeuver[];
  isAlternative: boolean;
  calculatedOffline: boolean;
  calculatedAt: number;
  /** Straight connector leg in meters from the real origin to the first road node. */
  startConnectorMeters?: number;
  /** Straight connector leg in meters from the last road node to the real destination. */
  endConnectorMeters?: number;
}

export interface Destination {
  id: string;
  name: string;
  category: string;
  address: string | null;
  latitude: number;
  longitude: number;
  regionId: string | null;
  source: 'offline_index' | 'saved_place' | 'manual_pin' | 'online_search';
  availableOffline: boolean;
  createdAt: number;
  /** Alternate names from OpenStreetMap (alt_name, old_name, brand, ...). */
  altNames?: string[];
}

export interface SavedPlace {
  id: string;
  userId: string | null;
  name: string;
  label: 'home' | 'work' | 'favorite' | 'trailhead' | 'custom';
  latitude: number;
  longitude: number;
  address: string | null;
  notes: string | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface ArrivalConfig {
  enterRadiusMeters: number;
  exitRadiusMeters: number; // Hysteresis: must be > enterRadiusMeters
  maxAccuracyMeters: number;
  minConsecutiveFixes: number;
  minDwellMs: number;
  maxDriftSpeedMps: number;
}

export type ArrivalProximityPhase =
  | 'far'
  | 'approaching'
  | 'confirming'
  | 'arrived';

export interface ArrivalState {
  phase: ArrivalProximityPhase;
  distanceToDestinationMeters: number;
  consecutiveValidFixes: number;
  firstEnteredAt: number | null;
  arrivedAt: number | null;
  lastFixAccuracyMeters: number | null;
  rejectionReason: string | null;
}

export interface PrivacyZone {
  id: string;
  userId: string | null;
  name: string;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export type AIModelStatus =
  | 'available'
  | 'downloading'
  | 'verifying'
  | 'installed'
  | 'loaded'
  | 'failed'
  | 'incompatible';

export interface DeviceCapabilities {
  platform: 'android' | 'ios' | 'web' | 'unknown';
  totalRamMb: number;
  availableRamMb: number;
  cpuCores: number;
  hasGpuAcceleration: boolean; // Metal on iOS, Vulkan/OpenCL/NNAPI on Android
  freeStorageMb: number;
}

export interface AIModelSpec {
  id: string;
  name: string;
  family: string;
  quantization: string; // e.g., 'Q4_K_M'
  parameterCountB: number;
  fileSizeBytes: number;
  minRamMb: number;
  recommendedRamMb: number;
  contextLength: number;
  downloadUrl: string;
  expectedSha256: string;
  license: string;
  version: string;
  localPath: string | null;
  status: AIModelStatus;
  downloadedBytes: number;
}

export type AIToolName =
  | 'get_current_location'
  | 'get_active_navigation'
  | 'get_destination_details'
  | 'get_activity_summary'
  | 'get_recent_activities'
  | 'get_weekly_statistics'
  | 'search_downloaded_places'
  | 'get_offline_region_status';

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  toolCallsUsed: AIToolName[];
  modelId: string | null;
  createdAt: number;
}

export interface SyncOperation {
  id: string;
  idempotencyKey: string;
  entityType: 'activity' | 'saved_place' | 'privacy_zone' | 'profile';
  entityId: string;
  operation: 'upsert' | 'delete';
  payloadJson: string;
  status: 'pending' | 'in_flight' | 'completed' | 'failed' | 'conflict';
  retryCount: number;
  nextRetryAt: number | null;
  lastError: string | null;
  createdAt: number;
  updatedAt: number;
}

export type MascotState =
  | 'idle'
  | 'walking'
  | 'journey'
  | 'arrival'
  | 'thinking'
  | 'syncing'
  | 'error';

export interface AppSettings {
  theme: 'dark' | 'light' | 'system';
  units: 'metric' | 'imperial';
  defaultActivityType: ActivityType;
  defaultRoutingProfile: RoutingProfile;
  defaultActivityVisibility: ActivityVisibility;
  arrivalConfig: ArrivalConfig;
  reducedMotionOverride: boolean | null;
  backgroundTrackingEnabled: boolean;
  offlineOnlyMode: boolean;
  cloudSyncEnabled: boolean;
  selectedAiModelId: string | null;
}

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
  bio: string | null;
  isGuest: boolean;
  defaultVisibility: ActivityVisibility;
  createdAt: number;
  updatedAt: number;
}
