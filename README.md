# KIP — Knowledgeable Intelligent Pathfinder

> **FIND YOUR WAY. KEEP YOUR JOURNEY.**

KIP is an **offline-first** mobile navigation, GPS activity tracking, and on-device AI companion built for Android and iOS. Core functionality—offline maps, offline routing, background GPS activity recording, local history, and on-device GGUF AI inference—never requires an internet connection or cloud account.

## Repository Structure

```text
kip/
├── apps/
│   ├── mobile/             # React Native + Expo (native dev builds), Expo Router, MapLibre, SQLite/Drizzle, llama.rn
│   └── api/                # Optional NestJS + Prisma + PostgreSQL/PostGIS backend (auth, sync, social)
├── packages/
│   ├── shared-types/       # Canonical domain types across mobile & backend
│   ├── validation/         # Zod schemas for inputs, auth, sync batches, and strict AI tool arguments
│   ├── activity-core/      # Geodesic math, GPS jump/jitter filtering, arrival state machine, privacy zones
│   └── routing-core/       # On-device A* road-graph router, turn-by-turn maneuvers, off-route detection
├── scripts/
│   └── generate-mascot-assets.mjs  # Generates KIP vector master, 1024x640 sprite atlas, icon, and splash PNGs
├── docs/                   # Architecture, Security, Privacy Draft, Licensing, Offline Acceptance Test
├── .env.example            # Environment variable template (never commit real secrets)
└── STATE.json              # Machine-readable project continuity state
```

## Prerequisites

- **Node.js** `>= 20` and **pnpm** `>= 9`
- **Android Native Builds**: JDK 21 + Android SDK (`ANDROID_HOME` configured) + Android device/emulator
- **iOS Native Builds**: macOS + Xcode + CocoaPods (cannot be built on Windows/Linux)
- **Optional Backend DB**: PostgreSQL (or Neon PostgreSQL) with PostGIS enabled

> **Important**: KIP uses native modules (`@maplibre/maplibre-react-native`, `llama.rn`, `expo-sqlite`, `expo-location`, `expo-task-manager`). **Expo Go is not supported** for production or full native testing; use Expo native development builds (`expo run:android` / `expo run:ios`).

## Installation & Commands

```bash
# 1. Install all workspace dependencies
pnpm install

# 2. Build shared packages and optional API
pnpm build

# 3. Typecheck entire monorepo
pnpm typecheck

# 4. Run all unit & integration tests
pnpm test

# 5. Regenerate KIP mascot vector & 1024x640 sprite sheet assets
pnpm generate:mascot
```

## Running the Apps

### Mobile App (Development Build)

```bash
# Copy env template (never place secrets in EXPO_PUBLIC_* vars)
cp .env.example apps/mobile/.env

# Start Metro bundler for dev client
pnpm mobile:start

# Build & run native Android development build (requires ANDROID_HOME & device/emulator)
pnpm mobile:android

# Build & run native iOS development build (requires macOS + Xcode)
pnpm mobile:ios
```

### Optional Cloud Backend (`apps/api`)

```bash
cp .env.example apps/api/.env
# Configure DATABASE_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET in apps/api/.env

pnpm --filter @kip/api prisma:validate
pnpm api:dev
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Security](docs/SECURITY.md)
- [Privacy Policy Draft](docs/PRIVACY_DRAFT.md)
- [Licensing & Store Compliance](docs/LICENSING_COMPLIANCE.md)
- [Mandatory Offline Acceptance Test](docs/OFFLINE_ACCEPTANCE_TEST.md)
