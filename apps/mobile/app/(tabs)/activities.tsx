import React, { useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../../src/theme/tokens';
import {
  ACTIVITY_TYPE_LABELS,
  formatDistance,
  formatDuration,
  useKipStore,
} from '../../src/store/useKipStore';
import { KipMascot } from '../../src/components/KipMascot';

export default function ActivitiesScreen() {
  const { colors } = useKipTheme();
  const activities = useKipStore((s) => s.activities);
  const units = useKipStore((s) => s.settings.units);

  const weeklyTotals = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recent = activities.filter((a) => a.startedAt >= weekAgo && !a.deletedAt);
    return {
      count: recent.length,
      distanceMeters: recent.reduce((s, a) => s + a.distanceMeters, 0),
      durationMs: recent.reduce((s, a) => s + a.elapsedDurationMs, 0),
    };
  }, [activities]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={activities.filter((a) => !a.deletedAt)}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.secondary }]}>Last 7 Days</Text>
            <View style={styles.summaryRow}>
              <View>
                <Text style={[KIP_TYPOGRAPHY.h2, { color: colors.text }]}>{weeklyTotals.count}</Text>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>Journeys</Text>
              </View>
              <View>
                <Text style={[KIP_TYPOGRAPHY.h2, { color: colors.text }]}>
                  {formatDistance(weeklyTotals.distanceMeters, units)}
                </Text>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>Distance</Text>
              </View>
              <View>
                <Text style={[KIP_TYPOGRAPHY.h2, { color: colors.text }]}>
                  {formatDuration(weeklyTotals.durationMs)}
                </Text>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>Time</Text>
              </View>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <KipMascot state="idle" size={84} />
            <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text, marginTop: 12 }]}>
              No Recorded Journeys Yet
            </Text>
            <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, textAlign: 'center', marginTop: 4 }]}>
              Start a walk, run, ride, or hike from the Record tab. Everything saves locally and works offline.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.cardHeader}>
              <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>{item.title}</Text>
              <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.secondary }]}>
                {ACTIVITY_TYPE_LABELS[item.type]} · {item.visibility}
              </Text>
            </View>
            <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, marginTop: 6 }]}>
              {formatDistance(item.distanceMeters, units)} · {formatDuration(item.elapsedDurationMs)}
              {item.elevationGainMeters !== null
                ? ` · +${Math.round(item.elevationGainMeters)}m elev`
                : ''}
            </Text>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  listContent: { padding: KIP_SPACING.lg, gap: KIP_SPACING.md },
  summaryCard: {
    padding: KIP_SPACING.lg,
    borderRadius: KIP_RADII.lg,
    borderWidth: 1,
    marginBottom: KIP_SPACING.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: KIP_SPACING.md,
  },
  emptyBox: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  card: {
    padding: KIP_SPACING.lg,
    borderRadius: KIP_RADII.lg,
    borderWidth: 1,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
