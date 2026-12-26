# KIP Design System Specification (Daylight Trail-Map & DMG Cartridge Craft)

> **Scope:** Authoritative UI/UX specification for **KIP (Knowledgeable Intelligent Pathfinder)** across `apps/mobile` (Expo / React Native) and `apps/web` (Landing Page at `https://kipways.vercel.app`).

## 1. Visual Identity & Always-Light Theme
KIP runs exclusively in **Daylight Trail-Map Mode** (no dark/light toggle) so the mobile app and landing page share one tactile physical instrument identity:

| Token | Value | Role |
| :--- | :--- | :--- |
| `background` / `--bg` | `#EEF1EA` | Warm physical trail-map paper canvas |
| `shell` / `--shell` | `#E0E3D8` | Game Boy DMG cartridge dock & deck surface |
| `shellShadow` / `--shell-shadow` | `#C3C8B9` | Tactile 3.5px physical bottom ledge |
| `surface` / `--surface` | `#F7F9F4` | Crisp elevated card & screen paper |
| `bezel` / `--bezel` | `#27312C` | Recessed handheld map lens frame |
| `primary` / `--primary` | `#0B6E4F` | Deep trail emerald (primary actions, routes, active tab) |
| `primaryContainer` | `#BFF4DC` | Soft mint status containers |
| `accent` / `--accent` | `#C4581A` | Terracotta destination & alert accent |
| `text` / `--ink` | `#131C18` | High-contrast ink |
| `textSecondary` / `--ink-muted` | `#4B5C54` | Secondary labels & metadata |

## 2. Navigation, Iconography & Layout
- **Docked Cartridge Mode Bar (`MAP` / `TIMER` / `GUIDE` / `MAPS`)**: Anchored at the bottom without floating overlay collisions so narrow/short mobile screens never clip behind chrome.
- **Crisp 2px Single-Stroke Icons**: Uniform geometric navigation, stopwatch, terminal, and slider icons (`apps/mobile/src/components/KipIcons.tsx`) with zero AI sparkle or duotone clutter.
- **Brand Mark & Favicon**: Face-zoom KIP explorer favicon (`apps/mobile/assets/kip/favicon.png` & `apps/web/assets/favicon.png`) synced across Expo Web favicon, iOS/Android launcher icons, adaptive foreground safe-zone icon, light `#EEF1EA` splash screen, and top navbar headers.

## 3. Core Offline UX Flows
1. **Mandatory Onboarding + Worldwide Draggable Radius Downloader**: Users drag the live map to frame their local area anywhere in the world and choose a compact radius (`5 km`, `15 km`, `30 km`) to cache MapLibre vector tiles, local Overpass OSM street geometry, and local POIs without slow bulk country downloads.
2. **Strict Map Gate (`Current Location -> Destination`)**: The Map screen refuses routing outside downloaded radius packs, auto-acquires Current Location, and connects directly to a Destination (tap map or search local places) with live GPS arrival & off-route detection.
3. **Auto-Running Timer**: Automatically starts timing when a trip begins or upon entering the `TIMER` tab, and auto-completes on confirmed destination arrival.
