import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../../src/theme/tokens';
import { formatDistance, useKipStore } from '../../src/store/useKipStore';
import {
  GpsIcon,
  NavigationIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  WifiOffIcon,
} from '../../src/components/KipIcons';
import { KipBadge, KipCard, SectionHeader } from '../../src/components/KipUI';

export default function MapScreen() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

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

  const navReadyCount = useMemo(
    () => offlineRegions.filter((r) => r.navigationReady).length,
    [offlineRegions],
  );
  const mapOnlyCount = useMemo(
    () => offlineRegions.filter((r) => r.mapReady && !r.navigationReady).length,
    [offlineRegions],
  );

  const handleLocateMe = async () => {
    setLocError(null);
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocError('Location permission denied.');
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
      setLocError(err instanceof Error ? err.message : 'Unable to get GPS fix');
    } finally {
      setLocating(false);
    }
  };

  const handleQuickSaveCurrentPin = () => {
    if (!currentLocation) {
      setLocError('Tap Locate first to capture your current GPS position.');
      return;
    }
    const now = Date.now();
    addSavedPlace({
      id: `place_${now}`,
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
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Full-bleed Map Viewport */}
      <View
        style={[
          styles.mapViewport,
          { backgroundColor: colors.primary, paddingTop: Math.max(insets.top + 10, 24) },
        ]}
      >
        {/* Topographic Vector Backdrop */}
        <Svg
          style={StyleSheet.absoluteFill}
          viewBox="0 0 400 380"
          preserveAspectRatio="xMidYMid slice"
        >
          {[60, 120, 180, 240, 300, 340].map((x) => (
            <Line
              key={`vx-${x}`}
              x1={x}
              y1="0"
              x2={x}
              y2="380"
              stroke="rgba(166, 232, 207, 0.06)"
              strokeWidth="1"
            />
          ))}
          {[60, 120, 180, 240, 300].map((y) => (
            <Line
              key={`hy-${y}`}
              x1="0"
              y1={y}
              x2="400"
              y2={y}
              stroke="rgba(166, 232, 207, 0.06)"
              strokeWidth="1"
            />
          ))}
          <Path
            d="M-10 260 Q 90 190, 190 220 T 410 150"
            fill="none"
            stroke="rgba(166, 232, 207, 0.16)"
            strokeWidth="2"
          />
          <Path
            d="M-10 310 Q 120 250, 230 275 T 410 220"
            fill="none"
            stroke="rgba(240, 201, 135, 0.12)"
            strokeWidth="1.5"
          />
          {/* User GPS Beacon */}
          <Circle
            cx="200"
            cy="190"
            r={currentLocation ? 28 : 18}
            fill="rgba(166, 232, 207, 0.15)"
          />
          <Circle
            cx="200"
            cy="190"
            r="8"
            fill={currentLocation ? '#A6E8CF' : '#F0C987'}
            stroke="#101B20"
            strokeWidth="3"
          />
        </Svg>

        {/* Floating Top Search Bar */}
        <View style={styles.topOverlay}>
          <Pressable
            onPress={() => router.push('/(tabs)/explore')}
            style={[
              styles.searchPill,
              { backgroundColor: colors.mapOverlay, borderColor: colors.border },
            ]}
          >
            <SearchIcon color={colors.textMuted} size={18} />
            <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, flex: 1 }]}>
              Search offline places or destinations...
            </Text>
          </Pressable>

          <View style={styles.badgeRow}>
            <KipBadge
              label={isOffline ? 'Offline Mode' : 'Online'}
              tone={isOffline ? 'accent' : 'secondary'}
              icon={isOffline ? <WifiOffIcon size={13} color={colors.accent} /> : undefined}
            />
            <KipBadge
              label={
                gpsAccuracyMeters !== null
                  ? `GPS ±${Math.round(gpsAccuracyMeters)}m`
                  : locating
                    ? 'Locating...'
                    : 'GPS Idle'
              }
              tone={gpsAccuracyMeters !== null && gpsAccuracyMeters <= 25 ? 'secondary' : 'neutral'}
              icon={<GpsIcon size={13} color={colors.secondary} />}
            />
          </View>
        </View>

        {/* Floating Map Action FABs */}
        <View style={styles.fabColumn}>
          <Pressable
            onPress={handleLocateMe}
            accessibilityLabel="Center on my GPS location"
            style={[styles.fab, { backgroundColor: colors.mapOverlay, borderColor: colors.border }]}
          >
            <GpsIcon size={20} color={colors.secondary} />
          </Pressable>
          <Pressable
            onPress={handleQuickSaveCurrentPin}
            accessibilityLabel="Save current location as offline pin"
            style={[styles.fab, { backgroundColor: colors.mapOverlay, borderColor: colors.border }]}
          >
            <PlusIcon size={20} color={colors.accent} />
          </Pressable>
        </View>

        {/* Bottom Coordinates & OSM Attribution */}
        <View style={styles.mapFooter}>
          <View style={[styles.coordPill, { backgroundColor: colors.mapOverlay }]}>
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.text }]}>
              {currentLocation
                ? `${currentLocation.latitude.toFixed(5)}, ${currentLocation.longitude.toFixed(5)}`
                : 'Tap GPS button to acquire live position'}
            </Text>
          </View>
          <Text style={[KIP_TYPOGRAPHY.caption, { color: 'rgba(243,247,245,0.65)', fontSize: 10 }]}>
            © OpenStreetMap contributors
          </Text>
        </View>
      </View>

      {/* Bottom Sheet Content */}
      <ScrollView
        style={styles.sheet}
        contentContainerStyle={styles.sheetContent}
        showsVerticalScrollIndicator={false}
      >
        {locError ? (
          <KipCard style={{ borderColor: colors.danger }}>
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.danger }]}>{locError}</Text>
          </KipCard>
        ) : null}

        {activeRoute ? (
          <KipCard elevated style={{ borderColor: colors.secondary }}>
            <View style={styles.routeHeader}>
              <NavigationIcon size={18} color={colors.secondary} />
              <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.secondary, flex: 1 }]}>
                Navigating ({activeRoute.profile})
              </Text>
              <Pressable onPress={() => setActiveRoute(null)}>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.danger, fontWeight: '700' }]}>
                  End
                </Text>
              </Pressable>
            </View>
            <Text style={[KIP_TYPOGRAPHY.h2, { color: colors.text, marginTop: 6 }]}>
              {formatDistance(activeRoute.distanceMeters, units)} ·{' '}
              {Math.max(1, Math.round(activeRoute.durationSeconds / 60))} min
            </Text>
            {activeRoute.maneuvers[0] ? (
              <Text style={[KIP_TYPOGRAPHY.body, { color: colors.accent, marginTop: 4 }]}>
                {activeRoute.maneuvers[0].instruction}
              </Text>
            ) : null}
          </KipCard>
        ) : null}

        <KipCard>
          <SectionHeader
            title="Offline Navigation Readiness"
            actionLabel="Manage"
            onAction={() => router.push('/(tabs)/profile')}
          />
          <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted }]}>
            {navReadyCount > 0
              ? `${navReadyCount} region(s) verified with both map tiles & routing graphs.`
              : mapOnlyCount > 0
                ? `${mapOnlyCount} region(s) have map tiles only. Download routing graphs in Profile to route offline.`
                : 'No offline regions downloaded yet. Download a region pack in Profile for full airplane-mode routing.'}
          </Text>
        </KipCard>

        <KipCard>
          <SectionHeader
            title={`Saved Places (${savedPlaces.length})`}
            actionLabel="Explore"
            onAction={() => router.push('/(tabs)/explore')}
          />
          {savedPlaces.length === 0 ? (
            <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted }]}>
              Tap the GPS button then + on the map to pin your current location offline.
            </Text>
          ) : (
            savedPlaces.slice(0, 4).map((p) => (
              <View key={p.id} style={[styles.placeRow, { borderTopColor: colors.border }]}>
                <PinIcon size={16} color={colors.secondary} />
                <View style={{ flex: 1 }}>
                  <Text style={[KIP_TYPOGRAPHY.body, { color: colors.text, fontWeight: '600' }]}>
                    {p.name}
                  </Text>
                  <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>
                    {p.latitude.toFixed(4)}, {p.longitude.toFixed(4)}
                  </Text>
                </View>
                <KipBadge label={p.label} tone="neutral" />
              </View>
            ))
          )}
        </KipCard>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  mapViewport: {
    height: '48%',
    minHeight: 300,
    justifyContent: 'space-between',
    padding: KIP_SPACING.lg,
    paddingTop: KIP_SPACING.xl,
  },
  topOverlay: { gap: KIP_SPACING.sm },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
  },
  badgeRow: { flexDirection: 'row', gap: KIP_SPACING.sm, flexWrap: 'wrap' },
  fabColumn: {
    position: 'absolute',
    right: KIP_SPACING.lg,
    bottom: 52,
    gap: KIP_SPACING.sm,
  },
  fab: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  coordPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: KIP_RADII.pill,
  },
  sheet: { flex: 1 },
  sheetContent: { padding: KIP_SPACING.lg, gap: KIP_SPACING.md, paddingBottom: 32 },
  routeHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    marginTop: 10,
    borderTopWidth: 1,
  },
});
