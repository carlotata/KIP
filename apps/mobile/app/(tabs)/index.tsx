import React, { useMemo, useState } from 'react';
import {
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
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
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
import { KipMapCanvas } from '../../src/components/KipMapCanvas';

export default function MapScreen() {
  const { colors, floatingShadow } = useKipTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const router = useRouter();

  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [recenterNonce, setRecenterNonce] = useState(0);

  const isOffline = useKipStore((s) => s.isOffline);
  const currentLocation = useKipStore((s) => s.currentLocation);
  const gpsAccuracyMeters = useKipStore((s) => s.gpsAccuracyMeters);
  const setCurrentLocation = useKipStore((s) => s.setCurrentLocation);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const activeRoute = useKipStore((s) => s.activeRoute);
  const savedPlaces = useKipStore((s) => s.savedPlaces);
  const addSavedPlace = useKipStore((s) => s.addSavedPlace);
  const selectedPlaceId = useKipStore((s) => s.focusedPlaceId);
  const setSelectedPlaceId = useKipStore((s) => s.setFocusedPlaceId);
  const units = useKipStore((s) => s.settings.units);
  const setActiveRoute = useKipStore((s) => s.setActiveRoute);
  const userId = useKipStore((s) => (s.user.isGuest ? null : s.user.id));

  const navReadyCount = useMemo(
    () => offlineRegions.filter((r) => r.navigationReady).length,
    [offlineRegions],
  );
  const mapOnlyCount = useMemo(
    () => offlineRegions.filter((r) => r.mapReady && !r.navigationReady).length,
    [offlineRegions],
  );

  const isLandscape = windowWidth > windowHeight;
  const mapHeight = isLandscape
    ? Math.max(240, Math.round(windowHeight * 0.58))
    : Math.max(410, Math.round(windowHeight * 0.66));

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
      setRecenterNonce((n) => n + 1);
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
      : colors.primary;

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

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Edge-to-Edge Live Interactive MapLibre Viewport */}
      <View
        style={[
          styles.mapViewport,
          {
            height: mapHeight,
            backgroundColor: colors.surfaceContainerLowest,
          },
        ]}
      >
        <KipMapCanvas
          currentLocation={currentLocation}
          savedPlaces={savedPlaces}
          activeRoute={activeRoute}
          recenterNonce={recenterNonce}
        />

        {/* Material 3 Expressive Floating Search Bar */}
        <View
          style={[
            styles.topChrome,
            { paddingTop: Math.max(insets.top + 10, 22) },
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
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: KIP_BORDER_WIDTH,
                borderBottomWidth: 3,
                borderBottomColor: colors.shellShadow,
              },
              floatingShadow,
            ]}
          >
            <SearchIcon color={colors.textSecondary} size={20} />
            <Text
              style={[
                KIP_TYPOGRAPHY.body,
                { color: colors.textSecondary, flex: 1 },
              ]}
              numberOfLines={1}
            >
              Search places or trailheads
            </Text>
            <View
              style={[
                styles.searchStatusChip,
                { backgroundColor: colors.surfaceContainerLow },
              ]}
            >
              <View
                style={[styles.statusDot, { backgroundColor: statusDotColor }]}
              />
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  KIP_TABULAR_NUMS,
                  { color: colors.text },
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
                  icon={<WifiOffIcon size={13} color={colors.onTertiaryContainer} />}
                />
              ) : null}
              {locating ? (
                <KipBadge
                  label="Acquiring GPS..."
                  tone="success"
                  icon={<GpsIcon size={13} color={colors.onPrimaryContainer} />}
                />
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Material 3 Expressive Floating Toolbar / FAB Cluster */}
        <View
          style={[
            styles.rightCapsuleAnchor,
            { bottom: isLandscape ? 54 : 58 },
          ]}
        >
          <FloatingCapsule
            orientation={isLandscape ? 'horizontal' : 'vertical'}
          >
            <FloatingCapsuleButton
              icon={
                <GpsIcon
                  size={20}
                  color={
                    currentLocation ? colors.onPrimaryContainer : colors.text
                  }
                />
              }
              active={Boolean(currentLocation)}
              onPress={handleLocateMe}
              accessibilityLabel="Center on my GPS location"
              accessibilityHint="Acquires live GPS coordinates"
            />
            <FloatingCapsuleButton
              icon={<PlusIcon size={20} color={colors.tertiary} />}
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

        {/* Clean Coordinates Pill & OSM Attribution */}
        <View style={styles.mapFooter}>
          <View
            style={[
              styles.coordPill,
              {
                backgroundColor: colors.chromeOverlay,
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

          <Text
            style={[
              KIP_TYPOGRAPHY.caption,
              styles.attribution,
              { color: colors.textSecondary },
            ]}
            maxFontSizeMultiplier={1.15}
          >
            © OpenStreetMap
          </Text>
        </View>
      </View>

      {/* Material 3 Expressive 28dp Bottom Sheet */}
      <View
        style={[
          styles.sheetShell,
          {
            backgroundColor: colors.sheetBackdrop,
            borderTopColor: colors.border,
            borderTopWidth: KIP_BORDER_WIDTH,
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

          {/* Active Navigation Maneuver Card */}
          {activeRoute ? (
            <View
              style={[
                styles.routeCard,
                {
                  backgroundColor: colors.primaryContainer,
                },
              ]}
            >
              <View style={styles.routeTopRow}>
                <View
                  style={[
                    styles.routeIconTile,
                    { backgroundColor: colors.primary },
                  ]}
                >
                  <NavigationIcon size={18} color={colors.onPrimary} filled />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.caption,
                      {
                        color: colors.onPrimaryContainer,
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
                      { color: colors.onPrimaryContainer, marginTop: 2 },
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
                    { backgroundColor: colors.danger },
                  ]}
                >
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.subhead,
                      { color: colors.onPrimary, fontWeight: '700' },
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
                    {
                      color: colors.onPrimaryContainer,
                      fontWeight: '600',
                      marginTop: KIP_SPACING.sm,
                    },
                  ]}
                >
                  {activeRoute.maneuvers[0].instruction}
                </Text>
              ) : null}
            </View>
          ) : null}

          {/* Offline Region Readiness */}
          <InsetGroupedSection style={styles.readinessSection}>
            <InsetRow
              title={readinessTitle}
              subtitle={readinessSubtitle}
              icon={<LayersIcon size={18} color="#FFFFFF" />}
              iconBg={KIP_ICON_BADGE_COLORS.maps}
              value={navReadyCount > 0 ? 'Ready' : 'Manage'}
              showChevron
              onPress={() => router.push('/(tabs)/profile')}
              accessibilityLabel={`Offline region readiness: ${readinessTitle}`}
            />
          </InsetGroupedSection>

          {/* Horizontal Saved Places Assist Chips */}
          <View style={styles.savedSection}>
            <View style={styles.savedHeaderRow}>
              <Text
                accessibilityRole="header"
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  { color: colors.primary, fontWeight: '700' },
                ]}
              >
                Saved Places ({savedPlaces.length})
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <TactilePressable
                  onPress={() => router.push('/(tabs)/activities')}
                  haptic="selection"
                  accessibilityRole="button"
                  accessibilityLabel="Open Journey History"
                  contentStyle={styles.seeAllBtn}
                >
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.subhead,
                      { color: colors.textSecondary, fontWeight: '700' },
                    ]}
                  >
                    History
                  </Text>
                </TactilePressable>
                <TactilePressable
                  onPress={() => router.push('/(tabs)/explore')}
                  haptic="selection"
                  accessibilityRole="button"
                  accessibilityLabel="Open Explore to manage saved places"
                  contentStyle={styles.seeAllBtn}
                >
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.subhead,
                      { color: colors.primary, fontWeight: '700' },
                    ]}
                  >
                    Manage
                  </Text>
                </TactilePressable>
              </View>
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
                      { backgroundColor: colors.secondaryContainer },
                    ]}
                  >
                    <PinIcon size={16} color={colors.onSecondaryContainer} filled />
                    <Text
                      style={[
                        KIP_TYPOGRAPHY.subhead,
                        { color: colors.onSecondaryContainer, fontWeight: '700' },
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
                      { backgroundColor: colors.surfaceContainerHigh },
                    ]}
                  >
                    <PlusIcon size={16} color={colors.textSecondary} />
                    <Text
                      style={[
                        KIP_TYPOGRAPHY.subhead,
                        { color: colors.text, fontWeight: '600' },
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
                        setSelectedPlaceId(
                          selectedPlaceId === place.id ? null : place.id,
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
                            ? colors.primaryContainer
                            : colors.surfaceContainerHigh,
                        },
                      ]}
                    >
                      <PinIcon
                        size={16}
                        color={
                          selected
                            ? colors.onPrimaryContainer
                            : colors.tertiary
                        }
                        filled
                      />
                      <Text
                        style={[
                          KIP_TYPOGRAPHY.subhead,
                          {
                            color: selected
                              ? colors.onPrimaryContainer
                              : colors.text,
                            fontWeight: '700',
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
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 18,
    paddingRight: 8,
    paddingVertical: 8,
    borderRadius: KIP_RADII.pill,
  },
  searchStatusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: KIP_RADII.pill,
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
  rightCapsuleAnchor: {
    position: 'absolute',
    right: KIP_SPACING.lg,
    bottom: 58,
    zIndex: 5,
  },
  mapFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: KIP_SPACING.lg,
    paddingBottom: 34,
    zIndex: 3,
  },
  coordPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: KIP_RADII.pill,
  },
  attribution: {
    fontWeight: '600',
  },
  sheetShell: {
    flex: 1,
    marginTop: -24,
    borderTopLeftRadius: KIP_RADII.sheet,
    borderTopRightRadius: KIP_RADII.sheet,
    overflow: 'hidden',
  },
  sheetScroll: {
    flex: 1,
  },
  sheetContent: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingBottom: 108,
  },
  errorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.sm,
    paddingLeft: KIP_SPACING.lg,
    paddingRight: KIP_SPACING.xs,
    paddingVertical: 6,
    borderRadius: KIP_RADII.md,
    marginBottom: KIP_SPACING.md,
  },
  dismissBtn: {
    width: KIP_TOUCH_TARGET,
    height: KIP_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeCard: {
    borderRadius: KIP_RADII.xl,
    padding: KIP_SPACING.lg,
    marginBottom: KIP_SPACING.md,
  },
  routeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
  },
  routeIconTile: {
    width: 40,
    height: 40,
    borderRadius: KIP_RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endRouteBtn: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: KIP_RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readinessSection: {
    marginTop: 0,
  },
  savedSection: {
    marginTop: KIP_SPACING.lg,
  },
  savedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: KIP_SPACING.xs,
    marginBottom: KIP_SPACING.sm,
  },
  seeAllBtn: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: KIP_SPACING.xs,
  },
  quickChipsScroll: {
    gap: KIP_SPACING.sm,
    paddingRight: KIP_SPACING.lg,
  },
  placeChip: {
    minHeight: KIP_TOUCH_TARGET,
    paddingHorizontal: 16,
    borderRadius: KIP_RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
