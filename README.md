# KIP — Knowledgeable Intelligent Pathfinder

> **FIND YOUR WAY. KEEP YOUR JOURNEY.**

KIP is a **100% offline** mobile navigation, GPS activity tracking, and on-device AI companion built for Android (with Material 3 Expressive UI/UX). Core functionality—offline vector maps, offline A* routing, background GPS activity recording, local history, and on-device GGUF AI inference—never requires an internet connection, cloud server, or account.

## Repository Structure

```text
kip/
├── apps/
│   ├── mobile/             # React Native + Expo (Material 3 Expressive), Expo Router, MapLibre, SQLite/Drizzle, llama.rn
│   └── web/                # Static Material 3 Expressive landing page (deploy on Vercel with Root Directory: apps/web)
├── packages/
│   ├── shared-types/       # Canonical domain types across mobile & core packages
│   ├── validation/         # Zod schemas for inputs and strict AI tool arguments
│   ├── activity-core/      # Geodesic math, GPS jump/jitter filtering, arrival state machine, privacy zones
│   └── routing-core/       # On-device A* road-graph router, turn-by-turn maneuvers, off-route detection
├── scripts/
│   └── generate-mascot-assets.mjs  # Generates KIP vector master, 1024x640 sprite atlas, icon, and splash PNGs
├── docs/                   # Architecture, Design System, Security, Privacy Draft, Licensing, Offline Acceptance Test
└── .env.example            # Optional offline region/model manifest URLs (never commit secrets)
```

## Prerequisites

- **Node.js** `>= 20` and **pnpm** `>= 9`
- **Android Native Builds**: JDK 21 + Android SDK (`ANDROID_HOME` configured) + Android device/emulator
- **iOS Native Builds**: macOS + Xcode + CocoaPods

> **Important**: KIP uses native modules (`@maplibre/maplibre-react-native`, `llama.rn`, `expo-sqlite`, `expo-location`, `expo-task-manager`). **Expo Go is not supported**; use Expo native development builds (`expo run:android` / `expo run:ios`).

## Installation & Commands

```bash
# 1. Install all workspace dependencies
pnpm install

# 2. Build shared packages
pnpm build

# 3. Typecheck entire monorepo
pnpm typecheck

# 4. Run all unit tests
pnpm test

# 5. Regenerate KIP mascot vector & 1024x640 sprite sheet assets
pnpm generate:mascot
```

## Running the Mobile App

```bash
# Optional: copy env template for offline region/model manifests
cp .env.example apps/mobile/.env

# Start Metro bundler for dev client
pnpm mobile:start

# Build & run native Android development build
pnpm mobile:android
```

## Landing Page (`apps/web`)

Deploy `apps/web` as a static site on **Vercel**:
1. Import this repository in Vercel.
2. Set **Root Directory** to `apps/web` and **Framework Preset** to `Other`.
3. Deploy — the page links directly to the latest Android arm64 APK in GitHub Releases.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Security](docs/SECURITY.md)
- [Privacy Policy Draft](docs/PRIVACY_DRAFT.md)
- [Licensing & Store Compliance](docs/LICENSING_COMPLIANCE.md)
- [Mandatory Offline Acceptance Test](docs/OFFLINE_ACCEPTANCE_TEST.md)
