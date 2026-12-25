import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  Path,
  Polygon,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_HAIRLINE,
  KIP_ICON_BADGE_COLORS,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TOUCH_TARGET,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
import { formatDistance, useKipStore } from '../../src/store/useKipStore';
import {
  CloseIcon,
  GpsIcon,
  LayersIcon,
  NavigationIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  WifiOffIcon,
} from '../../src/components/KipIcons';
import {
  FloatingCapsule,
  FloatingCapsuleButton,
  InsetGroupedSection,
  InsetRow,
  KipBadge,
  SheetGrabber,
  TactilePressable,
} from '../../src/components/KipUI';

function projectPlaceToCanvas(
  lat: number,
  lng: number,
  anchorLat: number | null,
  anchorLng: number | null,
  index: number,
): { x: number; y: number } {
  if (anchorLat !== null && anchorLng !== null) {
    const dx = (lng - anchorLng) * 1800;
    const dy = -(lat - anchorLat) * 1800;
    const clampedX = Math.max(54, Math.min(346, 200 + dx));
    const clampedY = Math.max(92, Math.min(340, 210 + dy));
    return { x: clampedX, y: clampedY };
  }
  const presets = [
    { x: 118, y: 158 },
    { x: 282, y: 146 },
    { x: 136, y: 274 },
    { x: 274, y: 266 },
    { x: 204, y: 122 },
  ];
  return presets[index % presets.length] ?? { x: 204, y: 122 };
}

export default function MapScreen() {
  const { colors, isDark, reduceMotion, floatingShadow } = useKipTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const router = useRouter();

  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);

  const isOffline = useKipStore((s) => s.isOffline);
  const currentLocation = useKipStore((s) => s.currentLocation);
  const gpsAccuracyMeters = useKipStore((s) => s.gpsAccuracyMeters);
  const setCurrentLocation = useKipStore((s) => s.setCurrentLocation);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const activeRoute = useKipStore((s) => s.activeRoute);
  const savedPlaces = useKipStore((s) => s.savedPlaces);
  const addSavedPlace = useKipStore((s) => s.addSavedPlace);
  const units = useKipStore((s) => s.settings.units);
  const setActiveRoute = useKipStore((s) => s.setActiveRoute);
  const userId = useKipStore((s) => (s.user.isGuest ? null : s.user.id));

  // Pulsing GPS beacon animation (respects Reduce Motion)
  const pulseAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) {
      pulseAnim.setValue(0.35);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim, reduceMotion]);

  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.85, 2.35],
  });
  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0.45, 0.35, 0],
  });

  const navReadyCount = useMemo(
    () => offlineRegions.filter((r) => r.navigationReady).length,
    [offlineRegions],
  );
  const mapOnlyCount = useMemo(
    () => offlineRegions.filter((r) => r.mapReady && !r.navigationReady).length,
    [offlineRegions],
  );

  const canvasPins = useMemo(
    () =>
      savedPlaces.slice(0, 6).map((place, idx) => ({
        place,
        pos: projectPlaceToCanvas(
          place.latitude,
          place.longitude,
          currentLocation?.latitude ?? null,
          currentLocation?.longitude ?? null,
          idx,
        ),
      })),
    [savedPlaces, currentLocation],
  );

  const isLandscape = windowWidth > windowHeight;
  const mapHeight = isLandscape
    ? Math.max(240, Math.round(windowHeight * 0.56))
    : Math.max(380, Math.round(windowHeight * 0.62));

  const handleLocateMe = async () => {
    setLocError(null);
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocError('Location permission denied. Enable access in device settings.');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCurrentLocation(
        { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
        pos.coords.accuracy ?? 15,
      );
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (err) {
      setLocError(err instanceof Error ? err.message : 'Unable to acquire GPS fix.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } finally {
      setLocating(false);
    }
  };

  const handleQuickSaveCurrentPin = () => {
    if (!currentLocation) {
      setLocError('Tap the GPS button first to acquire your current coordinates.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    setLocError(null);
    const now = Date.now();
    const id = `place_${now}`;
    addSavedPlace({
      id,
      userId,
      name: `Pinned Spot ${savedPlaces.length + 1}`,
      label: 'favorite',
      latitude: currentLocation.latitude,
      longitude: currentLocation.longitude,
      address: `${currentLocation.latitude.toFixed(5)}, ${currentLocation.longitude.toFixed(5)}`,
      notes: 'Saved offline from KIP Map',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    setSelectedPlaceId(id);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const statusDotColor = isOffline
    ? colors.warning
    : gpsAccuracyMeters !== null && gpsAccuracyMeters <= 25
      ? colors.success
      : colors.tint;

  const readinessTitle =
    navReadyCount > 0
      ? `${navReadyCount} Region${navReadyCount > 1 ? 's' : ''} Nav-Ready`
      : mapOnlyCount > 0
        ? `${mapOnlyCount} Map-Only Region${mapOnlyCount > 1 ? 's' : ''}`
        : 'Offline Regions';

  const readinessSubtitle =
    navReadyCount > 0
      ? 'Verified map tiles & offline routing graphs installed'
      : mapOnlyCount > 0
        ? 'Download routing graphs in Profile for offline turn-by-turn'
        : 'Download a region pack in Profile for airplane-mode routing';

  const scaleLabel = units === 'imperial' ? '600 ft' : '200 m';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Top 62% Full-Bleed Dark-First Topographic Map Viewport */}
      <View
        style={[
          styles.mapViewport,
          {
            height: mapHeight,
            backgroundColor: colors.primary,
          },
        ]}
      >
        {/* Layered Vector Topographic Cartography */}
        <Svg
          style={StyleSheet.absoluteFill}
          viewBox="0 0 400 440"
          preserveAspectRatio="xMidYMid slice"
          accessible={false}
        >
          <Defs>
            <RadialGradient id="topoGlow" cx="50%" cy="48%" r="55%">
              <Stop offset="0%" stopColor="#1B3C46" stopOpacity="0.85" />
              <Stop offset="65%" stopColor="#0F2128" stopOpacity="0.96" />
              <Stop offset="100%" stopColor="#09151A" stopOpacity="1" />
            </RadialGradient>
          </Defs>

          {/* Deep Terrain Base */}
          <Path d="M0 0 H400 V440 H0 Z" fill="url(#topoGlow)" />

          {/* Subtle Coordinate Graticule */}
          {[64, 132, 200, 268, 336].map((x) => (
            <Line
              key={`vx-${x}`}
              x1={x}
              y1="0"
              x2={x}
              y2="440"
              stroke="rgba(166, 232, 207, 0.045)"
              strokeWidth="1"
            />
          ))}
          {[72, 144, 216, 288, 360].map((y) => (
            <Line
              key={`hy-${y}`}
              x1="0"
              y1={y}
              x2="400"
              y2={y}
              stroke="rgba(166, 232, 207, 0.045)"
              strokeWidth="1"
            />
          ))}

          {/* Topographic Elevation Contours (Layered Major + Minor) */}
          <Path
            d="M-20 120 C 75 84, 150 155, 238 118 C 310 88, 365 130, 420 96"
            fill="none"
            stroke="rgba(166, 232, 207, 0.09)"
            strokeWidth="1"
          />
          <Path
            d="M-20 164 C 68 124, 152 198, 248 158 C 324 128, 365 166, 420 140"
            fill="none"
            stroke="rgba(166, 232, 207, 0.14)"
            strokeWidth="1.25"
          />
          <Path
            d="M-20 226 C 85 182, 168 258, 264 206 C 335 168, 372 204, 420 184"
            fill="none"
            stroke="rgba(166, 232, 207, 0.19)"
            strokeWidth="1.6"
          />
          <Path
            d="M-20 278 C 95 232, 180 302, 276 254 C 344 218, 380 250, 420 236"
            fill="none"
            stroke="rgba(240, 201, 135, 0.13)"
            strokeWidth="1.35"
          />
          <Path
            d="M-20 336 C 102 292, 186 346, 290 302 C 350 276, 385 304, 420 292"
            fill="none"
            stroke="rgba(166, 232, 207, 0.09)"
            strokeWidth="1"
          />

          {/* Closed Summit Contour Rings */}
          <Path
            d="M84 196 C 110 154, 188 156, 218 192 C 244 224, 212 272, 156 268 C 106 264, 62 232, 84 196 Z"
            fill="rgba(166, 232, 207, 0.03)"
            stroke="rgba(166, 232, 207, 0.13)"
            strokeWidth="1.2"
          />
          <Path
            d="M112 202 C 132 178, 178 180, 196 202 C 212 222, 192 248, 156 246 C 122 244, 96 222, 112 202 Z"
            fill="rgba(166, 232, 207, 0.035)"
            stroke="rgba(166, 232, 207, 0.18)"
            strokeWidth="1.1"
          />

          {/* Active Route Trail Overlay (when routing) */}
          {activeRoute ? (
            <Path
              d="M200 212 C 218 186, 244 176, 272 152 C 292 135, 314 128, 336 112"
              fill="none"
              stroke="#A6E8CF"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeDasharray="6 6"
            />
          ) : null}

          {/* Saved-Place Markers Plotted on Map Canvas */}
          {canvasPins.map(({ place, pos }) => {
            const isSelected = place.id === selectedPlaceId;
            return (
              <G key={place.id}>
                <Circle
                  cx={pos.x}
                  cy={pos.y}
                  r={isSelected ? 13 : 9}
                  fill={isSelected ? 'rgba(166, 232, 207, 0.28)' : 'rgba(240, 201, 135, 0.22)'}
                />
                <Circle
                  cx={pos.x}
                  cy={pos.y}
                  r={isSelected ? 6 : 4.8}
                  fill={isSelected ? '#A6E8CF' : '#F0C987'}
                  stroke="#0B1418"
                  strokeWidth="2"
                />
              </G>
            );
          })}

          {/* Subtle Compass Rose (Bottom-Left Cartographic Detail) */}
          <G transform="translate(36, 324)">
            <Circle
              cx="0"
              cy="0"
              r="17"
              fill="rgba(11, 20, 24, 0.56)"
              stroke="rgba(243, 247, 245, 0.18)"
              strokeWidth="1"
            />
            <Polygon points="0,-11 3.2,-1 0,-3.5 -3.2,-1" fill="#F0C987" />
            <Polygon points="0,11 3.2,1 0,3.5 -3.2,1" fill="rgba(243, 247, 245, 0.45)" />
            <Circle cx="0" cy="0" r="1.6" fill="#F3F7F5" />
          </G>
        </Svg>

        {/* Centered User GPS Pulsing Beacon */}
        <View style={styles.beaconLayer} pointerEvents="none">
          <Animated.View
            style={[
              styles.beaconPulse,
              {
                backgroundColor: currentLocation ? colors.tint : colors.accent,
                transform: [{ scale: pulseScale }],
                opacity: pulseOpacity,
              },
            ]}
          />
          <View
            style={[
              styles.beaconHalo,
              {
                backgroundColor: currentLocation
                  ? 'rgba(166, 232, 207, 0.22)'
                  : 'rgba(240, 201, 135, 0.22)',
              },
            ]}
          />
          <View
            style={[
              styles.beaconCore,
              {
                backgroundColor: currentLocation ? '#A6E8CF' : '#F0C987',
                borderColor: '#0B1418',
              },
            ]}
          />
        </View>

        {/* Floating Top Pill Search Bar + Compact Contextual Status */}
        <View
          style={[
            styles.topChrome,
            { paddingTop: Math.max(insets.top + 8, 20) },
          ]}
        >
          <TactilePressable
            onPress={() => router.push('/(tabs)/explore')}
            haptic="light"
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel="Search offline places or destinations"
            contentStyle={[
              styles.searchPill,
              {
                backgroundColor: colors.chromeOverlay,
                borderColor: colors.borderSubtle,
              },
              floatingShadow,
            ]}
          >
            <SearchIcon color={colors.textSecondary} size={18} />
            <Text
              style={[
                KIP_TYPOGRAPHY.body,
                { color: colors.textSecondary, flex: 1 },
              ]}
              numberOfLines={1}
            >
              Search places or trailheads
            </Text>
            <View style={styles.searchTrailingStatus}>
              <View
                style={[styles.statusDot, { backgroundColor: statusDotColor }]}
              />
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  KIP_TABULAR_NUMS,
                  { color: colors.textSecondary },
                ]}
                maxFontSizeMultiplier={1.2}
              >
                {isOffline
                  ? 'Offline'
                  : locating
                    ? 'Locating'
                    : gpsAccuracyMeters !== null
                      ? `±${Math.round(gpsAccuracyMeters)}m`
                      : 'GPS'}
              </Text>
            </View>
          </TactilePressable>

          {isOffline || locating ? (
            <View style={styles.contextBadgeRow}>
              {isOffline ? (
                <KipBadge
                  label="Offline Mode"
                  tone="accent"
                  icon={<WifiOffIcon size={13} color={colors.accent} />}
                />
              ) : null}
              {locating ? (
                <KipBadge
                  label="Acquiring GPS..."
                  tone="secondary"
                  icon={<GpsIcon size={13} color={colors.tint} />}
                />
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Right-Side Apple Maps-Style Stacked FloatingCapsule (horizontal in landscape) */}
        <View
          style={[
            styles.rightCapsuleAnchor,
            { bottom: isLandscape ? 64 : 62 },
          ]}
        >
          <FloatingCapsule
            orientation={isLandscape ? 'horizontal' : 'vertical'}
            autoDividers
          >
            <FloatingCapsuleButton
              icon={
                <GpsIcon
                  size={20}
                  color={currentLocation ? colors.tint : colors.text}
                />
              }
              active={Boolean(currentLocation)}
              onPress={handleLocateMe}
              accessibilityLabel="Center on my GPS location"
              accessibilityHint="Acquires live GPS coordinates"
            />
            <FloatingCapsuleButton
              icon={<PlusIcon size={20} color={colors.accent} />}
              onPress={handleQuickSaveCurrentPin}
              accessibilityLabel="Save current location as offline pin"
              accessibilityHint="Pins your current GPS coordinates offline"
            />
            <FloatingCapsuleButton
              icon={<LayersIcon size={19} color={colors.text} />}
              onPress={() => router.push('/(tabs)/profile')}
              accessibilityLabel="Manage offline map layers and regions"
              accessibilityHint="Opens offline region packs in Profile"
            />
          </FloatingCapsule>
        </View>

        {/* Bottom Map Footer: Scale Bar, Coordinates & OSM Attribution (>= 11pt) */}
        <View style={styles.mapFooter}>
          <View style={styles.mapFooterLeft}>
            <View
              style={[
                styles.coordPill,
                {
                  backgroundColor: colors.chromeOverlay,
                  borderColor: colors.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  KIP_TABULAR_NUMS,
                  { color: colors.text },
                ]}
                maxFontSizeMultiplier={1.2}
                numberOfLines={1}
              >
                {currentLocation
                  ? `${currentLocation.latitude.toFixed(4)}, ${currentLocation.longitude.toFixed(4)}`
                  : 'Tap GPS to locate'}
              </Text>
            </View>

            {/* Clean Scale Bar */}
            <View style={styles.scaleBarWrap} accessible={false}>
              <View style={styles.scaleBarTicks}>
                <View style={styles.scaleTickEnd} />
                <View style={styles.scaleBarLine} />
                <View style={styles.scaleTickEnd} />
              </View>
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  KIP_TABULAR_NUMS,
                  styles.scaleBarLabel,
                ]}
                maxFontSizeMultiplier={1.15}
              >
                {scaleLabel}
              </Text>
            </View>
          </View>

          <Text
            style={[KIP_TYPOGRAPHY.caption, styles.attribution]}
            maxFontSizeMultiplier={1.15}
          >
            © OpenStreetMap
          </Text>
        </View>
      </View>

      {/* Rounded Top-Corner Apple Maps Bottom Sheet */}
      <View
        style={[
          styles.sheetShell,
          {
            backgroundColor: colors.sheetBackdrop,
            borderTopColor: isDark ? colors.borderSubtle : colors.separator,
          },
          floatingShadow,
        ]}
      >
        <SheetGrabber />

        <ScrollView
          style={styles.sheetScroll}
          contentContainerStyle={styles.sheetContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Non-intrusive Error Banner */}
          {locError ? (
            <View
              style={[
                styles.errorPill,
                { backgroundColor: colors.dangerMuted },
              ]}
            >
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  { color: colors.danger, flex: 1 },
                ]}
              >
                {locError}
              </Text>
              <TactilePressable
                onPress={() => setLocError(null)}
                haptic="light"
                accessibilityRole="button"
                accessibilityLabel="Dismiss location error"
                contentStyle={styles.dismissBtn}
              >
                <CloseIcon size={16} color={colors.danger} />
              </TactilePressable>
            </View>
          ) : null}

          {/* Active Navigation Maneuver Card (when routing) */}
          {activeRoute ? (
            <View
              style={[
                styles.routeCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.separator,
                  borderWidth: KIP_HAIRLINE,
                },
              ]}
            >
              <View style={styles.routeTopRow}>
                <View
                  style={[
                    styles.routeIconTile,
                    { backgroundColor: colors.tintMuted },
                  ]}
                >
                  <NavigationIcon size={17} color={colors.tint} filled />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.caption,
                      {
                        color: colors.tint,
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                      },
                    ]}
                  >
                    Navigating · {activeRoute.profile}
                  </Text>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.title2,
                      KIP_TABULAR_NUMS,
                      { color: colors.text, marginTop: 1 },
                    ]}
                  >
                    {formatDistance(activeRoute.distanceMeters, units)} ·{' '}
                    {Math.max(1, Math.round(activeRoute.durationSeconds / 60))} min
                  </Text>
                </View>
                <TactilePressable
                  onPress={() => setActiveRoute(null)}
                  haptic="medium"
                  accessibilityRole="button"
                  accessibilityLabel="End active navigation"
                  contentStyle={[
                    styles.endRouteBtn,
                    { backgroundColor: colors.dangerMuted },
                  ]}
                >
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.subhead,
                      { color: colors.danger, fontWeight: '700' },
                    ]}
                  >
                    End
                  </Text>
                </TactilePressable>
              </View>

              {activeRoute.maneuvers[0] ? (
                <Text
                  style={[
                    KIP_TYPOGRAPHY.body,
                    { color: colors.accent, marginTop: KIP_SPACING.sm },
                  ]}
                >
                  {activeRoute.maneuvers[0].instruction}
                </Text>
              ) : null}
            </View>
          ) : null}

          {/* Offline Region Readiness Row */}
          <InsetGroupedSection style={styles.readinessSection}>
            <InsetRow
              title={readinessTitle}
              subtitle={readinessSubtitle}
              icon={<LayersIcon size={16} color="#FFFFFF" />}
              iconBg={KIP_ICON_BADGE_COLORS.maps}
              value={navReadyCount > 0 ? 'Ready' : 'Manage'}
              showChevron
              onPress={() => router.push('/(tabs)/profile')}
              accessibilityLabel={`Offline region readiness: ${readinessTitle}`}
            />
          </InsetGroupedSection>

          {/* Horizontal Scrollable Saved Places Quick-Chips */}
          <View style={styles.savedSection}>
            <View style={styles.savedHeaderRow}>
              <Text
                accessibilityRole="header"
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  styles.savedHeaderTitle,
                  { color: colors.textSecondary },
                ]}
              >
                Saved Places ({savedPlaces.length})
              </Text>
              <TactilePressable
                onPress={() => router.push('/(tabs)/explore')}
                haptic="selection"
                accessibilityRole="button"
                accessibilityLabel="Open Explore to see all saved places"
                contentStyle={styles.seeAllBtn}
              >
                <Text
                  style={[
                    KIP_TYPOGRAPHY.subhead,
                    { color: colors.tint, fontWeight: '600' },
                  ]}
                >
                  Explore
                </Text>
              </TactilePressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.quickChipsScroll}
            >
              {savedPlaces.length === 0 ? (
                <>
                  <TactilePressable
                    onPress={handleQuickSaveCurrentPin}
                    haptic="light"
                    accessibilityRole="button"
                    accessibilityLabel="Pin current GPS spot offline"
                    contentStyle={[
                      styles.placeChip,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.separator,
                      },
                    ]}
                  >
                    <PinIcon size={15} color={colors.tint} filled />
                    <Text
                      style={[
                        KIP_TYPOGRAPHY.subhead,
                        { color: colors.text, fontWeight: '600' },
                      ]}
                    >
                      Pin Current Spot
                    </Text>
                  </TactilePressable>

                  <TactilePressable
                    onPress={() => router.push('/(tabs)/explore')}
                    haptic="selection"
                    accessibilityRole="button"
                    accessibilityLabel="Add a saved place in Explore"
                    contentStyle={[
                      styles.placeChip,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.separator,
                      },
                    ]}
                  >
                    <PlusIcon size={15} color={colors.textSecondary} />
                    <Text
                      style={[
                        KIP_TYPOGRAPHY.subhead,
                        { color: colors.textSecondary, fontWeight: '600' },
                      ]}
                    >
                      Add in Explore
                    </Text>
                  </TactilePressable>
                </>
              ) : (
                savedPlaces.slice(0, 8).map((place) => {
                  const selected = place.id === selectedPlaceId;
                  return (
                    <TactilePressable
                      key={place.id}
                      onPress={() =>
                        setSelectedPlaceId((prev) =>
                          prev === place.id ? null : place.id,
                        )
                      }
                      haptic="selection"
                      accessibilityRole="button"
                      accessibilityLabel={`${place.name}, ${place.label} saved place`}
                      accessibilityState={{ selected }}
                      contentStyle={[
                        styles.placeChip,
                        {
                          backgroundColor: selected
                            ? colors.tintMuted
                            : colors.surface,
                          borderColor: selected
                            ? colors.tint
                            : colors.separator,
                        },
                      ]}
                    >
                      <PinIcon
                        size={15}
                        color={selected ? colors.tint : colors.accent}
                        filled
                      />
                      <Text
                        style={[
                          KIP_TYPOGRAPHY.subhead,
                          {
                            color: selected ? colors.tint : colors.text,
                            fontWeight: '600',
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {place.name}
                      </Text>
                    </TactilePressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  mapViewport: {
    width: '100%',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  topChrome: {
    paddingHorizontal: KIP_SPACING.lg,
    gap: KIP_SPACING.sm,
    zIndex: 4,
  },
  searchPill: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: KIP_SPACING.lg,
    paddingVertical: 10,
    borderRadius: KIP_RADII.pill,
    borderWidth: KIP_HAIRLINE,
  },
  searchTrailingStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: KIP_SPACING.sm,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  contextBadgeRow: {
    flexDirection: 'row',
    gap: KIP_SPACING.sm,
    flexWrap: 'wrap',
  },
  beaconLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  beaconPulse: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  beaconHalo: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  beaconCore: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
  },
  rightCapsuleAnchor: {
    position: 'absolute',
    right: KIP_SPACING.lg,
    bottom: 62,
    zIndex: 5,
  },
  mapFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: KIP_SPACING.lg,
    paddingBottom: 34,
    zIndex: 3,
  },
  mapFooterLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.sm,
    flexShrink: 1,
  },
  coordPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: KIP_RADII.pill,
    borderWidth: KIP_HAIRLINE,
  },
  scaleBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scaleBarTicks: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    width: 42,
    height: 7,
  },
  scaleTickEnd: {
    width: 1.5,
    height: 6,
    backgroundColor: 'rgba(243, 247, 245, 0.72)',
  },
  scaleBarLine: {
    flex: 1,
    height: 1.5,
    backgroundColor: 'rgba(243, 247, 245, 0.72)',
  },
  scaleBarLabel: {
    color: 'rgba(243, 247, 245, 0.78)',
  },
  attribution: {
    color: 'rgba(243, 247, 245, 0.74)',
    marginLeft: KIP_SPACING.sm,
  },
  sheetShell: {
    flex: 1,
    marginTop: -24,
    borderTopLeftRadius: KIP_RADII.sheet,
    borderTopRightRadius: KIP_RADII.sheet,
    borderTopWidth: KIP_HAIRLINE,
    overflow: 'hidden',
  },
  sheetScroll: {
    flex: 1,
  },
  sheetContent: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingTop: KIP_SPACING.xs,
    paddingBottom: KIP_SPACING.xl,
    gap: KIP_SPACING.md,
  },
  errorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.sm,
    paddingLeft: KIP_SPACING.md,
    paddingRight: KIP_SPACING.xs,
    paddingVertical: KIP_SPACING.xs,
    borderRadius: KIP_RADII.lg,
  },
  dismissBtn: {
    width: KIP_TOUCH_TARGET,
    height: KIP_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeCard: {
    borderRadius: KIP_RADII.lg,
    padding: KIP_SPACING.lg,
  },
  routeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
  },
  routeIconTile: {
    width: 36,
    height: 36,
    borderRadius: KIP_RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endRouteBtn: {
    minWidth: 56,
    minHeight: KIP_TOUCH_TARGET,
    paddingHorizontal: KIP_SPACING.md,
    borderRadius: KIP_RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readinessSection: {
    marginTop: 0,
  },
  savedSection: {
    gap: KIP_SPACING.sm,
  },
  savedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: KIP_SPACING.xs,
  },
  savedHeaderTitle: {
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  seeAllBtn: {
    minHeight: KIP_TOUCH_TARGET,
    justifyContent: 'center',
    paddingHorizontal: KIP_SPACING.sm,
  },
  quickChipsScroll: {
    gap: KIP_SPACING.sm,
    paddingRight: KIP_SPACING.lg,
  },
  placeChip: {
    minHeight: KIP_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: KIP_RADII.pill,
    borderWidth: KIP_HAIRLINE,
    maxWidth: 220,
  },
});
