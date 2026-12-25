import React, { useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../../src/theme/tokens';
import {
  ACTIVITY_TYPE_LABELS,
  formatDistance,
  formatDuration,
  useKipStore,
} from '../../src/store/useKipStore';
import { KipMascot } from '../../src/components/KipMascot';
import { ActivityIcon, ShieldIcon } from '../../src/components/KipIcons';
import { KipBadge, KipCard } from '../../src/components/KipUI';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function ActivitiesScreen() {
  const { colors } = useKipTheme();
  const activities = useKipStore((s) => s.activities);
  const units = useKipStore((s) => s.settings.units);

  const visibleActivities = useMemo(
    () => activities.filter((a) => !a.deletedAt),
    [activities],
  );

  const weeklyStats = useMemo(() => {
    const now = Date.now();
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const recent = visibleActivities.filter((a) => a.startedAt >= weekAgo);
    const byDay = [0, 0, 0, 0, 0, 0, 0];
    for (const act of recent) {
      const d = new Date(act.startedAt).getDay();
      const idx = d === 0 ? 6 : d - 1;
      byDay[idx] = (byDay[idx] ?? 0) + act.distanceMeters;
    }
    const maxDay = Math.max(1000, ...byDay);
    return {
      count: recent.length,
      distanceMeters: recent.reduce((s, a) => s + a.distanceMeters, 0),
      durationMs: recent.reduce((s, a) => s + a.elapsedDurationMs, 0),
      byDay,
      maxDay,
    };
  }, [visibleActivities]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={visibleActivities}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <KipCard elevated style={{ marginBottom: KIP_SPACING.sm }}>
            <View style={styles.summaryTop}>
              <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.secondary }]}>Last 7 Days</Text>
              <KipBadge label="Stored Locally" tone="neutral" />
            </View>

            <View style={styles.summaryRow}>
              <View>
                <Text style={[KIP_TYPOGRAPHY.h1, { color: colors.text }]}>{weeklyStats.count}</Text>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>Journeys</Text>
              </View>
              <View>
                <Text style={[KIP_TYPOGRAPHY.h1, { color: colors.secondary }]}>
                  {formatDistance(weeklyStats.distanceMeters, units)}
                </Text>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>Distance</Text>
              </View>
              <View>
                <Text style={[KIP_TYPOGRAPHY.h1, { color: colors.text }]}>
                  {formatDuration(weeklyStats.durationMs)}
                </Text>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>Time</Text>
              </View>
            </View>

            {/* 7-Day Distance Spark Bar Chart */}
            <View style={styles.chartWrap}>
              <Svg width="100%" height={78} viewBox="0 0 280 78">
                {weeklyStats.byDay.map((meters, idx) => {
                  const barH = Math.max(6, Math.round((meters / weeklyStats.maxDay) * 48));
                  const x = idx * 40 + 10;
                  const y = 54 - barH;
                  return (
                    <React.Fragment key={idx}>
                      <Rect
                        x={x}
                        y={y}
                        width={20}
                        height={barH}
                        rx={6}
                        fill={meters > 0 ? colors.secondary : colors.border}
                      />
                      <SvgText
                        x={x + 10}
                        y={72}
                        fontSize="10"
                        fontWeight="600"
                        fill={colors.textMuted}
                        textAnchor="middle"
                      >
                        {DAY_LABELS[idx]}
                      </SvgText>
                    </React.Fragment>
                  );
                })}
              </Svg>
            </View>
          </KipCard>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <KipMascot state="idle" size={92} />
            <Text style={[KIP_TYPOGRAPHY.h2, { color: colors.text, marginTop: 14 }]}>
              Your Journey Log Starts Here
            </Text>
            <Text
              style={[
                KIP_TYPOGRAPHY.body,
                { color: colors.textMuted, textAlign: 'center', marginTop: 6 },
              ]}
            >
              Record a walk, run, ride, or hike from the Record tab. Every track is saved locally in
              SQLite and works completely offline.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <KipCard>
            <View style={styles.cardHeader}>
              <View style={[styles.iconCircle, { backgroundColor: colors.surfaceElevated }]}>
                <ActivityIcon size={18} color={colors.secondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>{item.title}</Text>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>
                  {new Date(item.startedAt).toLocaleDateString()} · {ACTIVITY_TYPE_LABELS[item.type]}
                </Text>
              </View>
              <KipBadge
                label={item.visibility}
                tone="neutral"
                icon={<ShieldIcon size={12} color={colors.textMuted} />}
              />
            </View>

            <View style={[styles.metricsStrip, { borderTopColor: colors.border }]}>
              <View style={styles.metricCol}>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>DISTANCE</Text>
                <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.secondary }]}>
                  {formatDistance(item.distanceMeters, units)}
                </Text>
              </View>
              <View style={styles.metricCol}>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>TIME</Text>
                <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>
                  {formatDuration(item.elapsedDurationMs)}
                </Text>
              </View>
              <View style={styles.metricCol}>
                <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>ELEV</Text>
                <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>
                  {item.elevationGainMeters !== null
                    ? `+${Math.round(item.elevationGainMeters)}m`
                    : '—'}
                </Text>
              </View>
            </View>
          </KipCard>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  listContent: { padding: KIP_SPACING.lg, gap: KIP_SPACING.md, paddingBottom: 32 },
  summaryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: KIP_SPACING.md,
  },
  chartWrap: { marginTop: KIP_SPACING.md },
  emptyBox: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricsStrip: {
    flexDirection: 'row',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  metricCol: { flex: 1 },
});
