# KIP — Knowledgeable Intelligent Pathfinder

> **FIND YOUR WAY. KEEP YOUR JOURNEY.**

KIP is an **offline-first** Android pathfinder with a Daylight Trail-Map and tactile DMG cartridge look. It gives you worldwide offline maps with any radius from **1 km to 500 km**, direct **Current Location -> Destination** routing, an auto-running GPS trip timer, an on-device GGUF AI guide, and private local trip history. There are no accounts and no KIP servers.

After you download a map pack, search, routing, navigation, trip recording and the AI guide work with **no internet**. KIP uses the internet only when you start an online action: download a map pack (or search for an area to download), expand a pasted short Google Maps link, or check for app updates. The Privacy Policy in the app lists each action and its server.

Current version: **v1.0.36**

## What KIP Does

### Map tab
- Full-bleed MapLibre vector map with a floating search pill.
- Search by place name inside your downloaded packs and saved places (no internet call), coordinates, or pasted Google Maps links (full links work offline; short `maps.app.goo.gl` links need internet).
- Tap the map inside your downloaded area to set a destination, or paste a link to drop a pinpoint.
- **+ Pinpoint Mode** with a reticle, link paste, and saved pinpoint management.
- **Download Area** mode: drag the map, pick any radius from 1 km to 500 km, see the live radius box and size estimate, and tap **FIT** to zoom out and see the whole radius.
- Route preview sheet with route alternatives, Start, Save, and Open in Google Maps.
- Active turn-by-turn navigation: 3D pitched camera, turn banner, voice guidance on/off, live ETA, live timer, off-route recalc, and arrival alert.
- Your GPS position has its own KIP arrow pin.
- The 3-dot menu is a true overlay and does not move the saved pin chips.

### Record (Timer) tab
- Auto-starting GPS trip timer with elapsed time, distance, speed, elevation, and moving time.
- Start, Pause, Resume, Save and Stop.
- Background location task keeps recording while the screen is off.
- Trip history with details and GPX export.

### Guide tab
- Offline on-device AI chat powered by `llama.rn` with one curated 3B GGUF model.
- The model loads automatically on start and after download. It stays active; there is no Unload button.
- Animated KIP K-Arrow brand emblem in the header, empty state, and thinking bubble.
- Replies stream token by token for faster answers.
- The model gets your local context: GPS and accuracy, saved pins, active destination, active route, active trip, nearby places, recent trips, units, and downloaded maps.
- Built-in local tools: "Where am I?", "Save my current location as Home", "Start timer", "How far did I travel this week?", "My saved places", and nearest local place cards with a Route button.
- Follow-up chips stay above the input after a chat starts. Every reply keeps a "Route on Map" option.
- The ⋮ menu opens a clear "Delete all messages" action.

### Packs (Setup) tab
- Downloaded offline map areas with Ready/Incomplete status and Delete.
- Offline AI model download with progress, auto-load, and Delete (no deactivate).
- Distance units (km / mi), local notification permission, Legal and Safety links.
- Update chip turns into **Update vX** with a dot as soon as a newer release is found. The update popup asks once per day.
- Plain trail-paper background, same as the Timer tab.

### App-wide
- **Home-screen widget (Android):** a KIP quick-action widget with **Start Trip** and **Open Map** buttons. The widget files are added by the `withKipWidget` Expo config plugin, so they survive a prebuild.
- **Swipe pages:** slide left or right on the Timer, Guide, and Packs pages to move between tabs. On the Map tab, swipe from the right edge toward the left to open the Timer page, so the map can still be dragged freely. Tapping the bottom navigation also slides the whole page, while the tab bar stays fixed.
- **Custom loader:** the KIP skeleton loader stays on top until the database, fonts, map pack check, and installed AI model state are ready and the first route is settled. No page shows before the loader.
- **Location permission asked once:** KIP reuses an existing grant and does not ask again after a denial. Users can change it in device Settings.
- **Background map download:** the native map pack keeps downloading when the app is in the background. On return, KIP saves a pack that finished while the app was paused. An interrupted download restarts on the next start with the same center and radius.
- **Local notifications:** arrival, off-route warning, offline map ready, offline map failed, offline AI ready, and app update available. Notification text is plain and states what happened and what to do next.
- **Update flow:** instant OTA check first, then GitHub Releases APK self-update. The Update button reacts as soon as a release is found.
- **Always light theme:** warm trail-paper background (`#EEF1EA`), DMG cartridge shell (`#E0E3D8`), emerald primary (`#0B6E4F`), terracotta accent (`#C4581A`).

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
│   └── routing-core/       # On-device A* graph router, turn maneuvers, off-route detection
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
pnpm mobile:start   # Start the Expo dev server
pnpm mobile:android # Build & run native Android dev build
pnpm ota:export     # Export self-hosted OTA update bundle to apps/web/ota/
```

## Landing Page & OTA Host (`apps/web`)

Deployed on Vercel at `https://kipways.vercel.app` (Root Directory: `apps/web`, Framework Preset: `Other`). It links directly to the latest Android arm64 APK in GitHub Releases. The Android APK workflow (`.github/workflows/android-apk.yml`) runs on every push that changes `apps/mobile/**` or `packages/**`.

## Update History

### v1.0.36
- Offline routes follow real OpenStreetMap roads. A pack with no real road graph fails to download instead of saving a fake grid.
- Routes start at your real position and end at the real destination. The straight start and end legs no longer count as off-route, so navigation stops the off-route recalculation loop.
- Walking routes snap to a node that has a walking edge. Local roads and footpaths are kept for all radii. The road graph node cap is raised and drops whole roads when full.
- The Packs screen shows if each pack has real roads (`Real roads`), an old fallback grid (`Rough estimates (fallback grid)`), or no graph file (`No road data`). Packs with no usable roads show a red `No routes` badge, and a footer note tells you to delete and download them again.

### v1.0.35
- Vibration feedback is off everywhere. Taps, tab switches, swipes, save and alert actions no longer vibrate.
- Removed the unused `expo-haptics` package.

### v1.0.34
- Same-named places in different areas of a pack are no longer merged into one. Alternate names from duplicate entries are kept.
- Typo matching needs the same first letter, so short words like "park" no longer match unrelated places.
- Offline search ranking works on each place once per keystroke.
- Overpass place lookup has one 20 s budget shared by both servers.
- Removed the unused OSRM route parser.

### v1.0.33
- Offline place search is stronger. Packs store more places (up to 1500, more place types, including ways and relations) and keep alternate and former names. Search accepts small typos. Offline results rank by relevance first, then distance.
- Destination search and routing are on-device only. The app no longer sends search text or your location to Photon, Nominatim or OSRM.
- README, in-app legal text and the landing page describe KIP as offline-first and list each action that uses the internet.
- Tab swipe follows the finger 1:1. On release, both pages slide together as one sheet.

### v1.0.32
- Guide uses the branded KIP K-Arrow emblem again instead of the sprite atlas.
- Follow-up suggestion chips under the Guide chat now show their text; the message list no longer squeezes the chip row.

### v1.0.31
- Added an Android home-screen widget with **Start Trip** and **Open Map** quick actions, created by the `withKipWidget` Expo config plugin.
- Start Trip opens the Timer page and starts one trip through the `kip://record?autostart=1` deep link.

### v1.0.30
- Bottom tab bar is a floating rounded pill overlay again. It has no opaque strip, so the Map tab no longer shows an extra container.
- Tab screens keep bottom space clear for the pill, and the startup skeleton shows the same pill.

### v1.0.29
- Swipe between Map, Timer, Guide, and Packs pages with a full-page slide. Bottom navigation taps also slide the page.
- Packs and Guide use the plain Timer-style background; removed the guide-line backdrop.
- Bottom navigation is a floating rounded pill overlay on every tab, so the map runs behind it.
- AI model always loads automatically and stays active (no Unload button); Guide gets full local context (pins, GPS, destination, route, trips).
- Faster Guide replies: streaming tokens, shorter prompt, last 2 turns, 2048 context, 128-token cap.
- Update chip shows **Update vX** as soon as an update is found, even when the popup is snoozed.
- Radius preview zooms out to show the whole radius, with a FIT button in onboarding and download mode.
- GPS gets its own KIP arrow pin.
- Custom skeleton loader covers startup and route gating; no page flashes before it.
- Location permission is asked once.
- Background map download survives backgrounding, saves a pack finished while paused, and restarts interrupted downloads on next start.
- Guide uses the animated KIP K-Arrow brand emblem, always shows follow-up options, and uses a ⋮ menu with **Delete all messages**.
- The Map 3-dot menu is a true overlay.
- Clearer local notification text; added map ready, map failed, and AI model ready alerts.

### v1.0.28
- Shared `KipDialogModal` replaces Android `Alert.alert`.
- 3-dot search menu on Map.
- Long-press pinpoint modal fix and chip width cap.

### v1.0.27
- Clamped notice toast width, split long place names into title + subtitle, tap-to-expand route header.

### v1.0.26 – v1.0.24
- Auto-locate and fly camera to pasted Google Maps links (including short links via HTML `og:image`).
- Dedicated **+ Pinpoint Mode** with reticle, Google Maps link paste, Add Pinpoint from search, and saved pinpoint management.

### v1.0.23 – v1.0.19
- Free-text Save Place modal with saved-name update.
- Open in Google Maps button; improved Photon + Nominatim search ranking and offline token matching.
- Google Maps link paste; collapsed Legal rows in Packs.
- Removed SOS/POI category chips and Privacy Zones from Packs; grounded Guide prompts.
- Direct Point A to Point B routing; replaced Pin FAB with +; auto-name tapped destinations.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Security](docs/SECURITY.md)
- [Privacy Policy Draft](docs/PRIVACY_DRAFT.md)
- [Licensing & Store Compliance](docs/LICENSING_COMPLIANCE.md)
- [Mandatory Offline Acceptance Test](docs/OFFLINE_ACCEPTANCE_TEST.md)
