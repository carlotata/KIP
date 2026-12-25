import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../../src/theme/tokens';
import { formatDistance, useKipStore } from '../../src/store/useKipStore';

export default function MapScreen() {
  const { colors } = useKipTheme();
  const isOffline = useKipStore((s) => s.isOffline);
  const currentLocation = useKipStore((s) => s.currentLocation);
  const gpsAccuracyMeters = useKipStore((s) => s.gpsAccuracyMeters);
  const offlineRegions = useKipStore((s) => s.offlineRegions);
  const activeRoute = useKipStore((s) => s.activeRoute);
  const savedPlaces = useKipStore((s) => s.savedPlaces);
  const units = useKipStore((s) => s.settings.units);
  const setActiveRoute = useKipStore((s) => s.setActiveRoute);

  const navReadyCount = useMemo(
    () => offlineRegions.filter((r) => r.navigationReady).length,
    [offlineRegions],
  );
  const mapOnlyCount = useMemo(
    () => offlineRegions.filter((r) => r.mapReady && !r.navigationReady).length,
    [offlineRegions],
  );

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      {/* MapLibre Vector Canvas Container */}
      <View style={[styles.mapCanvas, { backgroundColor: colors.primary, borderColor: colors.border }]}>
        <View style={styles.statusRow}>
          <View style={[styles.pill, { backgroundColor: colors.mapOverlay }]}>
            <Text style={[KIP_TYPOGRAPHY.caption, { color: isOffline ? colors.accent : colors.secondary }]}>
              {isOffline ? 'OFFLINE MODE' : 'ONLINE'}
            </Text>
          </View>
          <View style={[styles.pill, { backgroundColor: colors.mapOverlay }]}>
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.text }]}>
              GPS: {gpsAccuracyMeters !== null ? `±${Math.round(gpsAccuracyMeters)}m` : 'Waiting for fix'}
            </Text>
          </View>
        </View>

        <View style={styles.mapCenterInfo}>
          <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.secondary }]}>
            MapLibre Offline Vector Canvas
          </Text>
          <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted, textAlign: 'center', marginTop: 4 }]}>
            {currentLocation
              ? `${currentLocation.latitude.toFixed(5)}, ${currentLocation.longitude.toFixed(5)}`
              : 'Enable location or select a downloaded offline region to center map.'}
          </Text>
          <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted, marginTop: 8 }]}>
            © OpenStreetMap contributors (ODbL)
          </Text>
        </View>
      </View>

      {/* Honest Offline Region Readiness Card */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>Offline Navigation Readiness</Text>
        <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, marginTop: 4 }]}>
          {navReadyCount > 0
            ? `${navReadyCount} region(s) verified ready for offline maps & routing.`
            : mapOnlyCount > 0
              ? `${mapOnlyCount} region(s) have map tiles only. Download routing graphs in Profile → Offline Regions to enable offline routing.`
              : 'No offline regions downloaded yet. Download a region (map tiles + routing graph) in Profile.'}
        </Text>
      </View>

      {/* Active Route / Navigation Control */}
      {activeRoute ? (
        <View style={[styles.card, { backgroundColor: colors.surfaceElevated, borderColor: colors.secondary }]}>
          <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.secondary }]}>
            Active Offline Route ({activeRoute.profile})
          </Text>
          <Text style={[KIP_TYPOGRAPHY.body, { color: colors.text, marginTop: 4 }]}>
            {formatDistance(activeRoute.distanceMeters, units)} · ~{Math.round(activeRoute.durationSeconds / 60)} min
          </Text>
          {activeRoute.maneuvers[0] ? (
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.accent, marginTop: 6 }]}>
              Next: {activeRoute.maneuvers[0].instruction}
            </Text>
          ) : null}
          <Pressable
            onPress={() => setActiveRoute(null)}
            style={[styles.stopBtn, { backgroundColor: colors.danger }]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '600' }}>Stop Navigation</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Saved Places Quick List */}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>
          Saved Places ({savedPlaces.length})
        </Text>
        {savedPlaces.length === 0 ? (
          <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, marginTop: 4 }]}>
            Save favorite trailheads or destinations from Explore for instant offline access.
          </Text>
        ) : (
          savedPlaces.slice(0, 4).map((p) => (
            <View key={p.id} style={styles.placeRow}>
              <Text style={[KIP_TYPOGRAPHY.body, { color: colors.text }]}>{p.name}</Text>
              <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>{p.label}</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: KIP_SPACING.lg, gap: KIP_SPACING.md },
  mapCanvas: {
    height: 300,
    borderRadius: KIP_RADII.xl,
    borderWidth: 1,
    padding: KIP_SPACING.md,
    justifyContent: 'space-between',
  },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between' },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: KIP_RADII.pill,
  },
  mapCenterInfo: { alignItems: 'center', marginBottom: 40 },
  card: {
    padding: KIP_SPACING.lg,
    borderRadius: KIP_RADII.lg,
    borderWidth: 1,
  },
  stopBtn: {
    marginTop: KIP_SPACING.md,
    paddingVertical: 10,
    borderRadius: KIP_RADII.md,
    alignItems: 'center',
  },
  placeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: KIP_SPACING.sm,
  },
});
