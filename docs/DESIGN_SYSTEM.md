# KIP Mobile Design System Specification (iOS-Native Craft)

> **Scope:** Authoritative UI/UX design specification for **KIP (Knowledgeable Intelligent Pathfinder)** on Expo / React Native (`apps/mobile`).
> **Product Mode:** *Operate* (task-first outdoor navigation, GPS telemetry, and private on-device AI). Earned familiarity beats decorative novelty—every screen should pass the **iOS Fluency Test** (a fluent iPhone user trusts every control immediately without pausing at web-ported boxes).
> **Runtime Constraints:** Uses existing workspace dependencies (`react-native-reanimated`, `expo-haptics`, `react-native-svg`, `react-native-safe-area-context`, `expo-router`). Translucent materials use calibrated `rgba()` layers (with optional native blur fallback) so builds remain zero-config and 100% offline-safe.

---

## 1. Forensic Diagnosis: Why the Current UI Feels "Off"

Audit of `apps/mobile/src/theme/tokens.ts`, `src/components/KipUI.tsx`, `app/(tabs)/_layout.tsx`, and all 7 screens identified 8 structural root causes:

1. **Web-Card Box Fatigue & Heavy Solid Borders (`KipUI.tsx`, all screens):** Every block (info banners, errors, empty states, settings) is wrapped in `<KipCard>` with `borderWidth: 1` and opaque `#2B424B` borders. `ProfileScreen` stacks 7 bordered cards with nested `infoBanner` boxes inside them—violating iOS surface hierarchy.
2. **Cramped 6-Tab Bar (`app/(tabs)/_layout.tsx`):** Six tabs (`Map`, `Explore`, `Record`, `History`, `KIP AI`, `Profile`) violate Apple HIG's 5-tab maximum on iPhone portrait, squeezing tab targets and wrapping icons in horizontal web-style pills (`paddingHorizontal: 12`) over a harsh 1px top border.
3. **Half-Height Split Map (`app/(tabs)/index.tsx`):** The map viewport is locked to `height: '48%'` (`minHeight: 300`) above a rigid `ScrollView`, reading like a web split-pane rather than Apple Maps / AllTrails full-bleed cartography with an interactive grabber sheet.
4. **Weak Typography Scale & Missing Large Titles (`tokens.ts`):** `h1` is only `26pt`, `body` is `14pt`, and `MapScreen`'s attribution drops to `10pt` (below Apple's `11pt` floor). Top-level tabs use generic `18pt` nav headers instead of iOS `34pt` Bold Large Titles. Only `RecordScreen` applies `tabular-nums`; `Activities`, `Map`, and `Profile` metrics jitter on update.
5. **Missing Inset Grouped List Grammar (`profile.tsx`, `explore.tsx`):** Settings and inventories use chunky bordered cards and side-by-side `toggleBtn` boxes instead of iOS Inset Grouped Lists (52pt rows, 29×29pt rounded-square colored icon badges, inset `0.5pt` hairlines, trailing values/chevrons, native `Switch`, and segmented controls).
6. **Sub-44pt Touch Targets & Dead Press States:** Interactive controls across all screens lack spring press feedback (`scale` / highlight fill). Multiple controls fail Apple's 44×44pt minimum: `SectionHeader` actions (~32pt), `Explore`/`Record` filter chips (34–36pt), `KIP AI` `Models`/`Stop` buttons (16–28pt), and `Map` `End` route button (~16pt).
7. **Unprotected Telemetry Controls (`record.tsx`):** Flat rectangular buttons (`borderRadius: 16`) with single-tap `Finish & Save` invite accidental recording stops during motion—contrasting with Strava/Apple Fitness circular tactile controls and deliberate stop friction.
8. **Hardcoded Dark-Mode Badge Alpha (`KipUI.tsx`) & Deprecated SafeArea (`onboarding.tsx`):** `KipBadge` hardcodes dark-only `rgba(166, 232, 207, 0.14)` tints that wash out in Light mode; `onboarding.tsx` imports `SafeAreaView` from `react-native` instead of `react-native-safe-area-context`.

---

## 2. Color & Tonal Surface Hierarchy

Depth comes from **tonal luminance steps** and **translucent hairlines**—never thick opaque borders. Both Dark (default) and Light appearances are first-class citizens with WCAG AA contrast (`≥ 4.5:1` body text, `≥ 3:1` large text/controls).

### 2.1 Semantic Color Tokens (`tokens.ts`)

| Token | Dark Mode (Default) | Light Mode | Role & Usage |
| :--- | :--- | :--- | :--- |
| `background` | `#0B1418` | `#F2F6F4` | Primary app canvas behind grouped lists and screens |
| `surface` | `#132026` | `#FFFFFF` | Secondary grouped surface (Inset Grouped containers, sheets, tab bar) |
| `surfaceElevated` | `#1B2C33` | `#E7EFEC` | Tertiary elevated surface (segmented wells, nested controls, pressed chips, input wells) |
| `surfacePressed` | `#1F333B` | `#E2EBE7` | Highlight fill on row/card press (`onPressIn`) |
| `separator` | `rgba(243, 247, 245, 0.09)` | `rgba(11, 20, 24, 0.09)` | `StyleSheet.hairlineWidth` (`0.5pt`) row dividers & subtle borders |
| `borderSubtle` | `rgba(243, 247, 245, 0.12)` | `rgba(11, 20, 24, 0.10)` | Floating chrome outline (map search pill, control capsule, composer) |
| `primary` | `#0F2128` | `#0F2128` | Deep cartographic map backdrop & brand anchor |
| `tint` (`secondary`) | `#A6E8CF` | `#127A5C` | Primary interactive tint (active tab, primary buttons, route line, active states) |
| `tintMuted` | `rgba(166, 232, 207, 0.14)` | `rgba(18, 122, 92, 0.12)` | Soft semantic pill fill & subtle active highlight |
| `accent` | `#F0C987` | `#B57214` | Warm amber accent (offline status, privacy badges, compass, caution highlights) |
| `accentMuted` | `rgba(240, 201, 135, 0.16)` | `rgba(181, 114, 20, 0.13)` | Soft amber pill fill |
| `text` | `#F3F7F5` | `#0B1418` | Primary label (`≥ 14:1` contrast on canvas & grouped surface) |
| `textSecondary` (`textMuted`) | `#8FA6AD` | `#4C646B` | Secondary labels, subtitles, inactive icons, section headers (`≥ 5.4:1`) |
| `textTertiary` | `#637C84` | `#728A91` | Placeholders, disclosure chevrons, OSM attribution (`≥ 3.5:1`) |
| `textInverse` | `#0B1418` | `#FFFFFF` | High-contrast text on `tint`, `accent`, or `danger` solid fills |
| `success` | `#5CD6A4` | `#15805B` | Verified GPS lock, SHA-256 verified offline region, completion |
| `warning` | `#F0C987` | `#B57214` | Offline-only fallback, low GPS accuracy, pending outbox |
| `danger` | `#F27474` | `#C93636` | Active LIVE recording dot, destructive actions, errors |
| `dangerMuted` | `rgba(242, 116, 116, 0.16)` | `rgba(201, 54, 54, 0.12)` | Soft destructive/live badge fill |
| `chromeOverlay` (`mapOverlay`) | `rgba(19, 32, 38, 0.86)` | `rgba(255, 255, 255, 0.88)` | Floating translucent map pills, control capsules, tab bar, floating composer |
| `sheetBackdrop` | `rgba(11, 20, 24, 0.94)` | `rgba(247, 250, 249, 0.96)` | Bottom sheet container fill over full-bleed map |
| `grabber` | `rgba(243, 247, 245, 0.28)` | `rgba(11, 20, 24, 0.22)` | 36×5pt bottom-sheet grabber pill |

### 2.2 Settings Badge Icon Colors (iOS Rounded-Square Tiles)
Leading `29×29pt` (`borderRadius: 7`) icon tiles inside Inset Grouped Lists use saturated, cohesive outdoor-native fills with crisp white/dark inner glyphs:
- **Maps / Offline Regions:** `#2B7A9E` (Ocean Slate)
- **On-Device AI / Compute:** `#1E8A6E` (Deep Mint)
- **Privacy Zones / Shield:** `#C98A2E` (Warm Amber)
- **Cloud Sync / Local Outbox:** `#3E6FB8` (Alpine Blue)
- **Appearance / Units:** `#627882` (Cool Slate)
- **Updates / Version:** `#5D6BB5` (Indigo)

### 2.3 Elevation & Shadow Rules
- **Grouped containers on canvas:** Zero drop shadow in Dark Mode (rely on `#0B1418` → `#132026` tonal lift); ultra-soft hairline border (`separator`) in Light Mode.
- **Floating map chrome (search pill, control capsule, bottom sheet, floating AI composer):**
  - `shadowColor: '#000000'`, `shadowOffset: { width: 0, height: 6 }`, `shadowOpacity: isDark ? 0.34 : 0.10`, `shadowRadius: 16`, `elevation: 8`.
- **Never** use zero-offset colored neon halos, gradient text, or one-sided accent bars on boxes.

---

## 3. Typography Scale & Rhythm

System font stack (**SF Pro Display / SF Pro Text** on iOS via React Native default `System` font; **Roboto** on Android). No decorative display faces in UI chrome.

### 3.1 Type Ramp (`KIP_TYPOGRAPHY`)

| Style | Size | Weight | Line Height | Letter Spacing | Usage |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `largeTitle` | `34pt` | `700` (Bold) | `41pt` | `-0.4` | Top-level screen headers (`Explore`, `Record`, `History`, `Profile`, `Onboarding`) |
| `title1` | `28pt` | `700` (Bold) | `34pt` | `-0.3` | Hero empty-state titles, onboarding headline |
| `title2` | `22pt` | `700` (Bold) | `28pt` | `-0.25` | Major sheet headers, active route ETA, primary summary stats |
| `headline` | `17pt` | `600` (Semibold) | `22pt` | `-0.2` | Inline nav titles, list row primary titles, primary button labels, modal headers |
| `body` | `15pt` | `400` (Regular) | `21pt` | `-0.1` | Primary prose, chat bubbles, descriptions, text inputs |
| `subhead` | `13pt` | `500` (Medium) | `18pt` | `0` | Row subtitles, metadata lines, segmented labels, grouped section headers (uppercase `0.5` tracking) |
| `footnote` | `12pt` | `500` (Medium) | `16pt` | `0` | Compact pills, badges, timestamps, grouped section footers, chart axis labels |
| `caption` | `11pt` | `600` (Semibold) | `13pt` | `0.1` | **Strict minimum floor** — Tab bar labels, OSM attribution, micro status dots |
| `metricHero` | `56pt` | `800` (Heavy) | `62pt` | `-1.5` | Live Record primary elapsed time hero (`tabular-nums`) |
| `metricValue` | `24pt` | `700` (Bold) | `29pt` | `-0.5` | Secondary telemetry cells, weekly summary numbers (`tabular-nums`) |

### 3.2 Typography Rules
- **Tabular Numerals Mandatory:** Every dynamic number (duration, distance, speed, elevation, coordinates, GPS accuracy `±Xm`, file sizes in MB, counts, dates) MUST include `fontVariant: ['tabular-nums']`.
- **Dynamic Type Safety:** Never set `allowFontScaling={false}` on body/list text; cap tab bar labels and compact cockpit badges at `maxFontSizeMultiplier={1.25}` so layout never clips at large iOS accessibility sizes.
- **Spacing Rhythm:** Tight inside groups (`4–8pt`), generous between groups (`24–28pt`), and always **more space above a section header (`20–24pt`) than below it (`8pt`)**.
- **Strict 11pt Floor:** Zero text anywhere in the app may render below `11pt`.

---

## 4. Layout, Spacing, Radii & Touch Ergonomics

### 4.1 Spacing & Grid (`KIP_SPACING`)
- Base unit: `4pt` scale (`xxs: 2`, `xs: 4`, `sm: 8`, `md: 12`, `lg: 16`, `xl: 24`, `xxl: 32`).
- **Standard Screen Horizontal Margin:** `16pt` (matches iOS `insetGrouped` standard).
- **Safe Area Compliance:** Always use `useSafeAreaInsets()` from `react-native-safe-area-context` (never `react-native`'s `SafeAreaView`). Account for top Dynamic Island/notch and bottom home indicator / floating tab bar clearance.

### 4.2 Corner Radii (`KIP_RADII`)
- `xs: 7` (29×29pt Settings icon badges—iOS continuous squircle ratio)
- `sm: 10` (Segmented control thumb, compact inline buttons)
- `md: 14` (Inset Grouped List containers, primary form inputs, medium cards)
- `lg: 18` (Chat bubbles, activity summary cards, primary pill-rect buttons)
- `sheet: 28` (Top corners of draggable bottom sheets)
- `pill: 999` (Search bars, filter chips, map control capsules, floating composer, badges, circular FABs)

### 4.3 Touch Targets & Tactile Motion
- **44×44pt Hard Floor:** Every tappable element MUST have rendered dimensions `≥ 44×44pt`, or an explicit `hitSlop` expanding its hit rect to `≥ 44×44pt`. Minimum `8pt` gap between adjacent interactive targets.
- **Tactile Press Feedback (`TactilePressable`):**
  - Powered by `react-native-reanimated` (`useSharedValue` + `withSpring`).
  - Standard buttons / chips / pills: scale to `0.97` on `onPressIn` (`{ damping: 18, stiffness: 360, mass: 0.6 }`), spring back to `1.0` on `onPressOut`.
  - Circular icon buttons / Record start button: scale to `0.93` on `onPressIn`.
  - List rows (`GroupedRow`): instant background tint to `colors.surfacePressed` (`80ms` press-in, `160ms` release), no scale distortion (matches UIKit `UITableViewCell` highlight).
  - **Reduce Motion:** Respect `useReducedMotion()` from `react-native-reanimated`—skip scale springs and crossfade opacity (`0.72`) instead.
- **Haptics Contract (`expo-haptics`):**
  - Tab switch / chip select / segmented toggle: `Haptics.selectionAsync()`
  - Map locate / pause-resume / sheet snap / sync trigger: `Haptics.impactAsync(ImpactFeedbackStyle.Light)`
  - Start recording / hold-to-finish confirm: `Haptics.impactAsync(ImpactFeedbackStyle.Medium)`
  - Pin saved / activity completed / privacy zone added: `Haptics.notificationAsync(NotificationFeedbackType.Success)`
  - GPS error / destructive cancel: `Haptics.notificationAsync(NotificationFeedbackType.Warning)`

---

## 5. Native iOS Component Grammar (`KipUI.tsx` & `KipIcons.tsx`)

Replace generic bordered `KipCard` stacks with a cohesive native iOS component vocabulary (while keeping `KipCard`, `KipBadge`, and `SectionHeader` exported for backwards compatibility):

1. **`LargeTitleHeader` (iOS Large Title Header):**
   - Renders `34pt` Bold `largeTitle` aligned left (`paddingHorizontal: 16`, `paddingTop: insets.top + 8`, `paddingBottom: 12`), optional trailing circular/pill action (`≥ 44×44pt`), and optional subtle subtitle (no decorative eyebrow kickers).
2. **`InsetGroupedSection` + `InsetRow` (Apple Settings Inset Grouped List):**
   - Outer section header: `13pt` Medium uppercase (`colors.textSecondary`, `letterSpacing: 0.5`, `paddingHorizontal: 32`, `marginBottom: 8`, `marginTop: 24`).
   - Group container: `backgroundColor: colors.surface`, `borderRadius: 16`, `marginHorizontal: 16`, `overflow: 'hidden'`, zero heavy outer borders (hairline `colors.separator` in Light mode only).
   - `InsetRow`: `minHeight: 52`, `paddingHorizontal: 16`, `paddingVertical: 11`, press highlight (`colors.surfacePressed`), full `accessibilityRole`/`accessibilityLabel`:
     - Optional leading **Icon Badge**: `30×30pt`, `borderRadius: 8`, tinted/colored background, `16pt` crisp glyph centered.
     - Center text stack: `15pt` Medium/Regular title (`colors.text`) + optional `13pt` subtitle (`colors.textSecondary`).
     - Trailing accessory: value text (`15pt`, `colors.textSecondary`, `tabular-nums`), status pill, native `Switch`, or `ChevronRightIcon` (`14pt`, `colors.textTertiary`).
   - **Inset Hairline Separator:** Between rows only (`height: StyleSheet.hairlineWidth`, `backgroundColor: colors.separator`, `marginLeft: hasIcon ? 58 : 16`).
   - Optional section footer: `12pt` (`colors.textSecondary`), `paddingHorizontal: 32`, `marginTop: 8` for helper text (eliminating nested `infoBanner` boxes).
3. **`FloatingCapsule` (Apple Maps Translucent Floating Control Capsule):**
   - Vertical or horizontal translucent pill (`backgroundColor: colors.chromeOverlay`, `borderWidth: StyleSheet.hairlineWidth`, `borderColor: colors.borderSubtle`, elevated soft shadow).
   - For stacked map controls: `width: 46`, `borderRadius: 23`, housing `46×46pt` icon buttons separated by centered `StyleSheet.hairlineWidth` hairlines (`width: 26`).
4. **`SheetGrabber` (iOS Sheet Grab Handle):**
   - Centered `36×5pt` rounded pill (`colors.grabber`, `borderRadius: 999`) inside a generous top touch/drag header zone on rounded (`borderTopLeftRadius: 28`, `borderTopRightRadius: 28`) bottom sheets.
5. **`TactileButton` (Primary / Secondary / Destructive / Ghost):**
   - `minHeight: 50` for full-width CTAs (`borderRadius: 14` or `pill`), `minHeight: 44` for compact inline buttons, `17pt` Semibold label, icon support, built-in `0.97` spring press feedback (`useReducedMotion()` aware), `accessibilityRole="button"`, loading & disabled states.
6. **`KipBadge` (Theme-Aware Status Pill):**
   - Uses semantic `tintMuted` / `accentMuted` / `dangerMuted` / `surfaceElevated` tokens from `useKipTheme()`—zero hardcoded dark-only `rgba` strings.
7. **Iconography (`KipIcons.tsx`):**
   - Uniform SF-Symbol-inspired SVG set (`2.0` stroke, rounded caps/joins) plus **filled variants for active tab bar icons** so active vs. inactive states read unmistakably without clunky pill wrappers.
   - Add `ChevronRightIcon`, `SettingsIcon`, `BellIcon`, `RefreshIcon`, `SunIcon`, `MoonIcon`, `LayersIcon`, `FlameIcon`, `ClockIcon`, `RouteIcon`, `ArrowUpIcon` while keeping all existing icon exports backwards-compatible.

---

## 6. Screen-by-Screen Rebuild Blueprint

### 6.1 Tab Bar (`apps/mobile/app/(tabs)/_layout.tsx`)
- **Airy Native Bar & Crisp Labels:**
  - Remove clunky `TabIconWrap` horizontal pill boxes and harsh `1px` opaque top borders.
  - Use translucent `colors.chromeOverlay`, `borderTopWidth: StyleSheet.hairlineWidth`, `borderTopColor: colors.separator`, `height: 54 + Math.max(insets.bottom, 8)`, `paddingTop: 6`.
  - Keep concise 1-word labels (`Map`, `Explore`, `Record`, `History`, `KIP`, `Profile`) at `11pt` Semibold (`maxFontSizeMultiplier={1.2}`) with `≥ 44pt` touch height and **filled active vs. outline inactive icons** (`colors.tint` active, `colors.textSecondary` inactive)—giving every tab generous breathing room without label wrapping or awkward pill clutter. (Alternatively, if consolidating to 5 tabs in future releases, `Explore` remains directly reachable via `href: null` from the Map search pill.)
  - Show a subtle `6pt` `colors.danger` dot badge on **Record** while `activeActivity?.status === 'recording'`.
  - Set `headerShown: false` on tab screens so each renders its own safe-area-aware `LargeTitleHeader`.

### 6.2 Map (`apps/mobile/app/(tabs)/index.tsx`)
- **Architecture:** Apple Maps iOS 18 spatial hierarchy—top **60%+ full-bleed dark-first topographic viewport** with richer layered contour lines, subtle compass rose, scale bar, pulsing user GPS beacon, and rendered saved-place pin markers.
- **Top Floating Chrome (`paddingTop: insets.top + 8`, `paddingHorizontal: 16`):**
  - **Floating Translucent Pill Search Bar** (`height: 48`, `borderRadius: 999`, `colors.chromeOverlay`, `borderSubtle` hairline, soft shadow): leading `SearchIcon`, `"Search places or trailheads"` (`15pt`, `colors.textSecondary`), trailing compact Offline/GPS status indicator dot. Tapping routes to `/(tabs)/explore`.
  - Slim contextual status pills underneath only when needed (Offline Mode / live `GPS ±Xm` in `tabular-nums`).
- **Right-Side Stacked `FloatingCapsule`:**
  - Anchored at `right: 16` above the sheet edge with 3 stacked `46×46pt` controls separated by `0.5pt` hairlines:
    1. **Locate Me (`GpsIcon`)** — active `colors.tint` when GPS locked.
    2. **Save Pin (`PlusIcon` / `PinIcon`)** — drops an offline pin at current coordinates with success haptic.
    3. **Layers / Regions (`LayersIcon`)** — jumps straight to offline region management in Profile.
- **Bottom-Left Coordinates & Attribution:**
  - Translucent coordinate pill (`11pt` `tabular-nums`) + `11pt` `© OpenStreetMap` attribution (strictly `≥ 11pt`).
- **Rounded Bottom Sheet (`borderTopLeftRadius: 28`, `borderTopRightRadius: 28`):**
  - Centered `SheetGrabber` (`36×5pt`) at top.
  - Active navigation maneuver highlight (if `activeRoute` exists: `22pt` `tabular-nums` distance/ETA, maneuver instruction, `44×44pt` `End` button).
  - Clean `InsetRow` for **Offline Region Readiness** (leading ocean-blue icon badge + disclosure chevron to Profile).
  - Horizontal scrollable **Saved Places Quick-Chips** (`minHeight: 44`, pin icon + name) for one-tap offline recall.

### 6.3 Explore (`apps/mobile/app/(tabs)/explore.tsx`)
- **Header:** `LargeTitleHeader` (`"Explore"`) with trailing `44×44pt` circular `+` button to open the inline Save Place composer.
- **Search & Category Filters:**
  - iOS rounded pill search bar (`height: 44`, `colors.surfaceElevated`) with leading `SearchIcon` and `44×44pt` clear (`×`) button when `query` is non-empty.
  - Horizontal pill category filter bar (`All`, `Favorite`, `Trailhead`, `Home`, `Work`) with `≥ 44pt` effective touch height (`minHeight: 36` + vertical `hitSlop`), spring press, and haptic selection.
- **Grouped Content (`InsetGroupedSection`):**
  - **Offline Search Index** section (`InsetRow` with leading colored icon badge + clean section footer explaining offline indexing).
  - **Saved Offline Places** section (`InsetRow` items with leading `30×30pt` pin badge, title, `tabular-nums` coordinates, offline badge/chevron).
  - Smooth inline **Save Offline Place** form with real GPS capture, haptics, and `50pt` `TactileButton` (`"Save Offline"`).

### 6.4 Record (`apps/mobile/app/(tabs)/record.tsx`)
- **Inspiration:** Apple Fitness+ / Strava iOS live workout cockpit.
- **Top Bar (`insets.top + 8`):** Compact activity sport selector pill (`Walk`, `Run`, `Cycle`, `Hike`, `Outdoor`, `≥ 44pt` touch target, haptic selection) + live **4-bar GPS Signal Strength Indicator** colored by `gpsAccuracyMeters` + `tabular-nums` accuracy label.
- **Hero Telemetry Canvas (Zero Heavy Boxy Cards):**
  - Massive centered **`56pt` Heavy `tabular-nums` Duration Hero** (`00:00:00`) with uppercase `12pt` tracking label above.
  - High-contrast **Distance** (`32pt` Bold `tabular-nums`, `colors.tint`) directly below.
  - Clean **3-column Metrics Rail** (`Avg Speed`, `Moving Time`, `Elevation Gain`) separated by subtle `StyleSheet.hairlineWidth` vertical hairlines—all `tabular-nums`.
- **Bottom Pinned Tactile Action Dock:**
  - **Idle:** Iconic `72pt` circular/wide-pill mint **Start** button (`PlayIcon`, `0.94` spring press, medium haptic) wired to `startBackgroundTrackingSession`.
  - **Active / Paused:** Side-by-side large tactile **Pause / Resume** (`72pt` circle/pill) + **Finish** pill with deliberate protection (long-press or inline confirmation) wired to `stopBackgroundTrackingSession` + `notifyActivitySaved`.

### 6.5 History / Activities (`apps/mobile/app/(tabs)/activities.tsx`)
- **Header:** `LargeTitleHeader` (`"History"`) with subtle `"On Device"` status pill.
- **7-Day Summary Surface:** Elevated grouped container (`colors.surface`, `borderRadius: 18`, zero dark outer border) with `tabular-nums` totals (`Journeys`, `Distance`, `Time`) and refined rounded-cap 7-day bar chart with subtle horizontal baseline gridline and `≥ 11pt` day labels.
- **Recorded Journeys (`InsetGroupedSection`):**
  - Each `InsetRow` displays a leading `30×30pt` sport icon badge, journey title (`15pt` Semibold), date + sport subtitle (`13pt`), and right-aligned `tabular-nums` distance + duration.
  - **Tap-to-Expand Inline Detail Drawer:** Tapping any journey smoothly reveals elevation gain, average speed, and privacy visibility inside the row without jarring modal jumps.
- **Empty State:** Calm centered `KipMascot`, `22pt` Bold title, 2-line local-SQLite copy, and a `50pt` `TactileButton` (`"Start First Journey"` → `/(tabs)/record`).

### 6.6 KIP AI (`apps/mobile/app/(tabs)/ai.tsx`)
- **Header (`paddingTop: insets.top + 8`):** Clean translucent bar (`colors.chromeOverlay`, `StyleSheet.hairlineWidth` bottom hairline) with `38pt` `KipMascot`, title `"KIP"`, compact model status dot pill (`loadedAiModelId` or `"No Model"`), and `44pt`-target `"Models"` pill routing to Profile.
- **Empty State:** Centered `KipMascot` (`80pt`), `"Private On-Device AI"` (`22pt` Bold), concise zero-cloud-fallback promise, and 3 suggested prompts rendered inside a single `InsetGroupedSection` of `InsetRow`s with trailing `ChevronRightIcon`.
- **Chat Thread:** Airy borderless iOS Messages bubbles—user bubbles right-aligned in `colors.tint` (`borderRadius: 20`, `borderBottomRightRadius: 6`), assistant bubbles left-aligned in `colors.surface` (`borderRadius: 20`, `borderBottomLeftRadius: 6`), with `11pt` muted timestamp caption. Inline thinking bar with `44pt`-target `Stop` button.
- **Floating Translucent Pill Composer:** Respects keyboard & `insets.bottom`, `borderRadius: 26`, `colors.chromeOverlay`, hairline `borderSubtle`, embedded `44×44pt` circular mint Send button (`ArrowUpIcon` / `SendIcon`). Preserves `KipLocalAIEngine` 100%.

### 6.7 Profile (`apps/mobile/app/(tabs)/profile.tsx`)
- **Complete Apple Settings `InsetGroupedSection` Architecture:**
- **Header:** `LargeTitleHeader` (`"Profile"`).
- **Apple-ID-Style Identity Card:** Top grouped surface (`colors.surface`, `borderRadius: 16`) with `56pt` `KipMascot`, `20pt` Bold `user.displayName`, Guest/Account badge, and Local-First subtitle.
- **Grouped Sections (30×30pt tinted rounded-square icon badges + 0.5pt inset dividers):**
  1. **OFFLINE & MAPS:** Offline Regions count + SHA-256 readiness status.
  2. **ON-DEVICE AI:** Quantized GGUF model rows showing file size (`MB`), min RAM, license, and theme-aware status pill.
  3. **PRIVACY & SAFETY:** Existing Privacy Zones + interactive `"+ Add 300m Zone"` row (`colors.tint`) + Default Activity Visibility row.
  4. **LOCAL-FIRST SYNC:** Interactive `"Sync Now"` row displaying local SQLite journey count and live outbox status.
  5. **PREFERENCES:** `"Appearance"` (`Dark` / `Light` toggle/segmented control with `MoonIcon`/`SunIcon`) and `"Units"` (`Metric (km)` / `Imperial (mi)`).
  6. **APP UPDATES & ABOUT:** `"Check for Updates"` row wired to `appUpdater.ts` (with inline `TactileButton` APK download when `update_available`), version row (`v{KIP_CURRENT_VERSION}`), and `"View Onboarding"` row routing to `/onboarding`.

### 6.8 Onboarding (`apps/mobile/app/onboarding.tsx`)
- **Classic Apple "Welcome to KIP" Sheet (`useSafeAreaInsets` — never raw `SafeAreaView`):**
  - **Hero:** Centered `KipMascot` (`96pt`) + `32–34pt` Bold `"Welcome to KIP"` + concise `15pt` subtitle.
  - **3 Borderless Icon-Led Feature Rows** (`gap: 20`, `40×40pt` tinted rounded-square icons, zero heavy cards):
    1. **Offline Maps & Routing** — Verified regional tiles & graphs that work in airplane mode.
    2. **Private Background GPS** — Tracks stay in local SQLite; GPS runs only while recording.
    3. **On-Device Local AI** — Optional quantized GGUF models with zero cloud fallback.
  - **Bottom Pinned Action Dock (`paddingBottom: Math.max(insets.bottom, 16)`):**
    - Secondary `TactileButton` (`"Allow Location Access"`) + subtle inline permission status feedback.
    - Prominent mint `TactileButton` (`"Continue in Guest Mode"`, `52pt`) — never forcing an account or AI download.
    - `12pt` centered reassurance footer.

---

## 7. Implementation Checklist & Quality Gates

Before any screen rebuild is marked complete, verify every item below:

- [ ] **No Web-Card Boxes:** Zero `borderWidth: 1` opaque boxes; use tonal surfaces (`#0B1418` → `#132026` → `#1B2C33`) + `StyleSheet.hairlineWidth` rgba separators.
- [ ] **Airy Tab Bar Ergonomics:** Clean translucent tab bar with hairline top separator, filled active vs. outline inactive icons, concise 1-word `11pt` labels, zero clunky pill wrappers.
- [ ] **44×44pt Touch Floor:** Every `Pressable`, chip, header action, close/end button, and composer send button has `≥ 44×44pt` effective hit area.
- [ ] **Typography & Tabular Floor:** Zero text `< 11pt`; Large Titles (`34pt` Bold) on top-level screens; `tabular-nums` on every timer, distance, coordinate, count, and size.
- [ ] **Tactile Feedback & Reduce Motion:** All buttons/pills use Reanimated spring press (`0.97` / `0.93`) + `expo-haptics` and honor `useReducedMotion()`; list rows use subtle highlight fills.
- [ ] **Dark & Light Parity:** Both themes render cleanly with zero hardcoded dark-mode rgba strings in components (`KipBadge`, `TabIconWrap`, overlays).
- [ ] **Zero Regression:** Preserve all existing Zustand store hooks, SQLite persistence, offline readiness logic, GPS background tracker, and on-device AI engine bindings.
