# KIP Architecture Decisions

## 1. True Offline-First Resource Separation
Map rendering tiles and routing graphs are tracked as **independent resources** (`map_tiles`, `routing_graph`, `search_index`, `elevation_dem`) inside `offline_resources`.
- Each resource has its own download state (`not_downloaded`, `downloading`, `paused`, `verifying`, `ready`, `failed`, `corrupted`), byte progress, and SHA-256 checksum.
- `OfflineRegion.navigationReady` is computed as `mapReady && routingReady`. Map tiles alone **never** mark a region ready for offline navigation.
- Public OpenStreetMap tile servers are never bulk-downloaded; regions must come from a licensed tile/graph manifest (`EXPO_PUBLIC_OFFLINE_MANIFEST_URL`).

## 2. Offline Routing Engine (`@kip/routing-core` + Valhalla Adapter)
- `KipLocalGraphRouter` implements an on-device A* router over `kip-graph-v1` graphs supporting `walking`, `cycling`, and `driving` profiles, penalty-based route alternatives, bearing-derived turn maneuvers, and `evaluateRouteProgress` off-route detection.
- The graph built with each radius pack is a simplified grid, not real roads. It carries no street names, and the UI labels the route as an offline estimate. Real-road graphs need prebuilt OSM data (see the routing data plan).
- `OfflineNavigationService.registerNativeValhallaEngine()` provides a clean adapter seam for native Valhalla Mobile tiles on Android/iOS dev builds.
- Missing routing graphs or unsupported travel modes throw structured `OfflineRoutingError` codes rather than returning fake straight-line routes.

## 3. Isolated Background GPS & Crash Recovery (`@kip/activity-core`)
- Background GPS runs in `expo-task-manager` (`KIP_BACKGROUND_LOCATION_TASK`) with foreground service notification on Android and `UIBackgroundModes: ["location"]` on iOS.
- `GpsTrackProcessor` filters poor accuracy, duplicate timestamps, stationary jitter, and activity-type-bounded implausible jumps, while computing moving time and hysteresis-filtered elevation gain/loss.
- Full processor state is serializable (`serialize()`) into SQLite `activities.tracker_snapshot_json` alongside incremental `activity_points` rows so active journeys survive unexpected app termination.
- GPS tracking has zero runtime dependency on the AI engine, map renderer, or network state.

## 4. Reliable Destination Arrival Detection
- `ArrivalDetector` rejects single noisy fixes by enforcing: horizontal accuracy gate (`maxAccuracyMeters`), GPS drift/jump rejection (`maxDriftSpeedMps`), consecutive valid fix count (`minConsecutiveFixes`), dwell-time (`minDwellMs`), and exit hysteresis (`exitRadiusMeters > enterRadiusMeters`).

## 5. On-Device AI (`llama.rn` + Strict Tool Allowlist)
- `evaluateModelCompatibility` gates GGUF models by device RAM and free storage; models are never auto-downloaded.
- `KipLocalAIEngine` integrates `llama.rn` with streaming tokens, cancellation, memory-pressure unloading, and `<think>` tag stripping. If no model is loaded, it reports the honest state with a recovery action and **never** falls back to cloud LLMs.
- `KipAIToolRegistry` enforces an 8-tool allowlist validated with `.strict()` Zod schemas—forbidding raw SQL, filesystem access, arbitrary HTTP, or secret access.

## 6. Optional Local-First Cloud Sync & Backend
- Guest Mode requires no account. Local SQLite is always authoritative.
- `LocalFirstSyncEngine` uses a transactional outbox (`sync_operations`), UUID idempotency keys, exponential backoff, conflict detection where newer local data is never overwritten by stale server data, tombstone deletions, and non-destructive guest-to-account migration.
