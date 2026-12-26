# KIP — Knowledgeable Intelligent Pathfinder

> **FIND YOUR WAY. KEEP YOUR JOURNEY.**

KIP is a **100% offline** Android pathfinder with Daylight Trail-Map & tactile DMG cartridge UI/UX: worldwide draggable radius offline maps (`5 / 15 / 30 km`), direct `Current Location -> Destination` A* street routing, an auto-running GPS trip timer, and a private on-device GGUF AI guide. Zero accounts, zero cloud servers.

## Repository Structure

```text
kip/
├── apps/
│   ├── mobile/             # React Native + Expo, Expo Router, MapLibre, SQLite/Drizzle, llama.rn
│   └── web/                # Static landing page & OTA host (https://kipways.vercel.app)
├── packages/
│   ├── shared-types/       # Canonical domain types across mobile & core packages
│   ├── validation/         # Zod schemas for inputs and strict AI tool arguments
│   ├── activity-core/      # Geodesic math, GPS jump/jitter filtering, arrival state machine, privacy zones
│   └── routing-core/       # On-device A* road-graph router, turn-by-turn maneuvers, off-route detection
├── scripts/
│   └── publish-ota.mjs     # Exports self-hosted Android OTA bundle to apps/web/ota/
├── docs/                   # Architecture, Design System, Security, Privacy Draft, Licensing, Offline Acceptance Test
└── .env.example            # Optional offline manifest / OTA URLs (never commit secrets)
```

## Prerequisites

- **Node.js** `>= 20` and **pnpm** `>= 9`
- **Android Native Builds**: JDK 21 + Android SDK (`ANDROID_HOME` configured) + Android device/emulator
- **iOS Native Builds**: macOS + Xcode + CocoaPods

> **Important**: KIP uses native modules (`@maplibre/maplibre-react-native`, `llama.rn`, `expo-sqlite`, `expo-location`, `expo-task-manager`). **Expo Go is not supported**; use Expo native development builds (`expo run:android` / `expo run:ios`).

## Commands

```bash
pnpm install        # Install all workspace dependencies
pnpm build          # Build shared packages
pnpm typecheck      # Typecheck entire monorepo
pnpm test           # Run all unit tests
pnpm mobile:android # Build & run native Android dev build
pnpm ota:export     # Export self-hosted OTA update bundle to apps/web/ota/
```

## Landing Page & OTA Host (`apps/web`)

Deployed on Vercel at `https://kipways.vercel.app` (Root Directory: `apps/web`, Framework Preset: `Other`), linking directly to the latest Android arm64 APK in GitHub Releases.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Security](docs/SECURITY.md)
- [Privacy Policy Draft](docs/PRIVACY_DRAFT.md)
- [Licensing & Store Compliance](docs/LICENSING_COMPLIANCE.md)
- [Mandatory Offline Acceptance Test](docs/OFFLINE_ACCEPTANCE_TEST.md)
