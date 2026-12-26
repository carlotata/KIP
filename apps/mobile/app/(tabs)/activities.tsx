import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  LayoutAnimation,
  Platform,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import type { ActivityRecord, ActivityType } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_ICON_BADGE_COLORS,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
import { KipTopoBackdrop } from '../../src/components/KipTopoBackdrop';
import {
  ACTIVITY_TYPE_LABELS,
  formatDistance,
  formatDuration,
  useKipStore,
} from '../../src/store/useKipStore';
import { KipMascot } from '../../src/components/KipMascot';
import {
  ActivityIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ClockIcon,
  CompassIcon,
  FlameIcon,
  MountainIcon,
  PlayIcon,
  RouteIcon,
  ShieldIcon,
  TrashIcon,
} from '../../src/components/KipIcons';
import {
  InsetRow,
  KipBadge,
  TactileButton,
  TactilePressable,
} from '../../src/components/KipUI';
import { Kicker, KipLensHeader } from '../../src/components/KipPanels';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

function formatSpeed(mps: number, units: 'metric' | 'imperial'): string {
  if (!Number.isFinite(mps) || mps <= 0) {
    return units === 'imperial' ? '0.0 mph' : '0.0 km/h';
  }
  if (units === 'imperial') {
    return `${(mps * 2.23694).toFixed(1)} mph`;
  }
  return `${(mps * 3.6).toFixed(1)} km/h`;
}

function getActivityBadgeStyle(type: ActivityType): {
  bg: string;
  icon: React.ReactNode;
} {
  switch (type) {
    case 'running':
      return {
        bg: KIP_ICON_BADGE_COLORS.record,
        icon: <FlameIcon size={18} color="#FFFFFF" />,
      };
    case 'cycling':
      return {
        bg: KIP_ICON_BADGE_COLORS.maps,
        icon: <RouteIcon size={18} color="#FFFFFF" />,
      };
    case 'hiking':
      return {
        bg: KIP_ICON_BADGE_COLORS.ai,
        icon: <MountainIcon size={18} color="#FFFFFF" />,
      };
    case 'outdoor':
      return {
        bg: KIP_ICON_BADGE_COLORS.privacy,
        icon: <CompassIcon size={18} color="#FFFFFF" />,
      };
    case 'walking':
    default:
      return {
        bg: KIP_ICON_BADGE_COLORS.explore,
        icon: <ActivityIcon size={18} color="#FFFFFF" />,
      };
  }
}

export default function ActivitiesScreen() {
  const { colors, reduceMotion } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const activities = useKipStore((s) => s.activities);
  const removeActivity = useKipStore((s) => s.removeActivity);
  const units = useKipStore((s) => s.settings.units);
  const [expandedId, setExpandedId] = useState<string | null>(null);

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

  const toggleExpand = useCallback(
    (id: string) => {
      if (!reduceMotion) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      }
      setExpandedId((prev) => (prev === id ? null : id));
    },
    [reduceMotion],
  );

  const renderActivityItem = useCallback(
    ({ item }: { item: ActivityRecord }) => {
      const isExpanded = expandedId === item.id;
      const badge = getActivityBadgeStyle(item.type);
      const dateStr = new Date(item.startedAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      });

      return (
        <View
          style={[
            styles.journeyCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: KIP_BORDER_WIDTH,
              borderBottomWidth: 3,
              borderBottomColor: colors.shellShadow,
            },
          ]}
        >
          <InsetRow
            title={item.title}
            subtitle={`${dateStr} · ${ACTIVITY_TYPE_LABELS[item.type]}`}
            icon={badge.icon}
            iconBg={badge.bg}
            showChevron={false}
            onPress={() => toggleExpand(item.id)}
            accessibilityLabel={`${item.title}, ${ACTIVITY_TYPE_LABELS[item.type]}, ${formatDistance(item.distanceMeters, units)}, ${formatDuration(item.elapsedDurationMs)}`}
            accessibilityHint={
              isExpanded
                ? 'Double tap to collapse journey details'
                : 'Double tap to inspect elevation, speed, and privacy'
            }
            rightAccessory={
              <View style={styles.rowMetricsWrap}>
                <View style={styles.rowMetricsCol}>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.body,
                      KIP_TABULAR_NUMS,
                      { color: colors.primary, fontWeight: '700' },
                    ]}
                  >
                    {formatDistance(item.distanceMeters, units)}
                  </Text>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.footnote,
                      KIP_TABULAR_NUMS,
                      { color: colors.textSecondary },
                    ]}
                  >
                    {formatDuration(item.elapsedDurationMs)}
                  </Text>
                </View>
                {isExpanded ? (
                  <ChevronDownIcon size={16} color={colors.primary} />
                ) : (
                  <ChevronRightIcon size={16} color={colors.textTertiary} />
                )}
              </View>
            }
          >
            {isExpanded ? (
              <View
                style={[
                  styles.detailDrawer,
                  {
                    backgroundColor: colors.surfaceContainerHigh,
                  },
                ]}
              >
                <View style={styles.detailCell}>
                  <View style={styles.detailLabelRow}>
                    <MountainIcon size={13} color={colors.textSecondary} />
                    <Text
                      style={[KIP_TYPOGRAPHY.caption, { color: colors.textSecondary }]}
                      maxFontSizeMultiplier={1.25}
                    >
                      ELEVATION
                    </Text>
                  </View>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.body,
                      KIP_TABULAR_NUMS,
                      { color: colors.text, fontWeight: '700', marginTop: 4 },
                    ]}
                  >
                    {item.elevationGainMeters !== null
                      ? units === 'imperial'
                        ? `+${Math.round(item.elevationGainMeters * 3.28084)} ft`
                        : `+${Math.round(item.elevationGainMeters)} m`
                      : '—'}
                  </Text>
                </View>

                <View style={styles.detailCell}>
                  <View style={styles.detailLabelRow}>
                    <ClockIcon size={13} color={colors.textSecondary} />
                    <Text
                      style={[KIP_TYPOGRAPHY.caption, { color: colors.textSecondary }]}
                      maxFontSizeMultiplier={1.25}
                    >
                      AVG SPEED
                    </Text>
                  </View>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.body,
                      KIP_TABULAR_NUMS,
                      { color: colors.text, fontWeight: '700', marginTop: 4 },
                    ]}
                  >
                    {formatSpeed(item.averageSpeedMps, units)}
                  </Text>
                </View>

                <View style={styles.detailCell}>
                  <View style={styles.detailLabelRow}>
                    <ShieldIcon size={13} color={colors.tertiary} />
                    <Text
                      style={[KIP_TYPOGRAPHY.caption, { color: colors.textSecondary }]}
                      maxFontSizeMultiplier={1.25}
                    >
                      STORAGE
                    </Text>
                  </View>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.body,
                      { color: colors.text, fontWeight: '700', marginTop: 4 },
                    ]}
                  >
                    Local SQLite
                  </Text>
                </View>

                <TactilePressable
                  onPress={() => removeActivity(item.id)}
                  haptic="light"
                  accessibilityLabel={`Delete ${item.title}`}
                  contentStyle={{
                    width: 36,
                    height: 36,
                    borderRadius: KIP_RADII.xs,
                    backgroundColor: colors.dangerMuted,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <TrashIcon size={16} color={colors.danger} />
                </TactilePressable>
              </View>
            ) : null}
          </InsetRow>
        </View>
      );
    },
    [
      colors.primary,
      colors.surfaceContainerHigh,
      colors.surfaceContainerLow,
      colors.tertiary,
      colors.text,
      colors.textSecondary,
      colors.textTertiary,
      expandedId,
      toggleExpand,
      units,
    ],
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <KipTopoBackdrop />
      <FlatList
        data={visibleActivities}
        keyExtractor={(item) => item.id}
        renderItem={renderActivityItem}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: KIP_SPACING.xl },
        ]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            <KipLensHeader
              includeTopInset
              topInset={insets.top}
              statusLabel="TRIP LOG"
              title="Journey history"
              subtitle={
                visibleActivities.length === 0
                  ? 'No trips saved yet'
                  : `${visibleActivities.length} trip${visibleActivities.length === 1 ? '' : 's'} · ${formatDistance(weeklyStats.distanceMeters, units)} this week`
              }
              mascot={<KipMascot state="idle" size={50} />}
              chips={[{ label: 'ON DEVICE', live: true }, { label: 'SQLITE' }]}
              rightAccessory={
                <TactilePressable
                  onPress={() => router.replace('/(tabs)/record')}
                  haptic="light"
                  accessibilityLabel="Back to timer"
                  contentStyle={[
                    styles.backBtn,
                    {
                      backgroundColor: colors.surfaceContainerHigh,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.caption,
                      { color: colors.text, fontWeight: '800' },
                    ]}
                  >
                    BACK
                  </Text>
                </TactilePressable>
              }
            />

            <Kicker>01 / WEEK</Kicker>

            {/* Expressive 7-Day Activity Summary Card */}
            <View
              style={[
                styles.summaryCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth: KIP_BORDER_WIDTH,
                  borderBottomWidth: 3.5,
                  borderBottomColor: colors.shellShadow,
                },
              ]}
            >
              <View style={styles.summaryTop}>
                <Text
                  accessibilityRole="header"
                  style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}
                >
                  Last 7 Days
                </Text>
                <KipBadge
                  label={
                    weeklyStats.count === 1
                      ? '1 journey'
                      : `${weeklyStats.count} journeys`
                  }
                  tone="secondary"
                />
              </View>

              <View style={styles.summaryMetricsRow}>
                <View style={styles.summaryMetricCol}>
                  <Text style={[styles.summaryMetricValue, { color: colors.text }]}>
                    {weeklyStats.count}
                  </Text>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.footnote,
                      { color: colors.textSecondary, marginTop: 2 },
                    ]}
                  >
                    Journeys
                  </Text>
                </View>

                <View style={styles.summaryMetricCol}>
                  <Text
                    style={[styles.summaryMetricValue, { color: colors.primary }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {formatDistance(weeklyStats.distanceMeters, units)}
                  </Text>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.footnote,
                      { color: colors.textSecondary, marginTop: 2 },
                    ]}
                  >
                    Distance
                  </Text>
                </View>

                <View style={[styles.summaryMetricCol, styles.summaryMetricEnd]}>
                  <Text
                    style={[styles.summaryMetricValue, { color: colors.text }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {formatDuration(weeklyStats.durationMs)}
                  </Text>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.footnote,
                      { color: colors.textSecondary, marginTop: 2 },
                    ]}
                  >
                    Time
                  </Text>
                </View>
              </View>

              <View
                style={styles.chartWrap}
                accessible
                accessibilityLabel={`7-day distance chart, total ${formatDistance(weeklyStats.distanceMeters, units)}`}
              >
                <Svg width="100%" height={86} viewBox="0 0 280 86">
                  <Line
                    x1={8}
                    y1={30}
                    x2={272}
                    y2={30}
                    stroke={colors.outlineVariant}
                    strokeWidth={1}
                    strokeDasharray="3 4"
                  />
                  <Line
                    x1={8}
                    y1={60}
                    x2={272}
                    y2={60}
                    stroke={colors.outlineVariant}
                    strokeWidth={1}
                  />
                  {weeklyStats.byDay.map((meters, idx) => {
                    const barH =
                      meters > 0
                        ? Math.max(12, Math.round((meters / weeklyStats.maxDay) * 50))
                        : 8;
                    const x = idx * 40 + 10;
                    const y = 60 - barH;
                    return (
                      <React.Fragment key={idx}>
                        <Rect
                          x={x}
                          y={y}
                          width={20}
                          height={barH}
                          rx={8}
                          fill={
                            meters > 0
                              ? colors.primary
                              : colors.surfaceContainerHighest
                          }
                        />
                        <SvgText
                          x={x + 10}
                          y={79}
                          fontSize="11"
                          fontWeight="700"
                          fill={meters > 0 ? colors.text : colors.textSecondary}
                          textAnchor="middle"
                        >
                          {DAY_LABELS[idx]}
                        </SvgText>
                      </React.Fragment>
                    );
                  })}
                </Svg>
              </View>
            </View>

            {visibleActivities.length > 0 ? (
              <View style={styles.sectionLabelRow}>
                <Kicker>02 / JOURNEYS</Kicker>
                <KipBadge
                  label={`${visibleActivities.length}`}
                  tone="neutral"
                />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <View
              style={[
                styles.emptyMascotRing,
                { backgroundColor: colors.primaryContainer },
              ]}
            >
              <KipMascot state="idle" size={84} />
            </View>
            <Text
              style={[
                KIP_TYPOGRAPHY.title1,
                { color: colors.text, marginTop: KIP_SPACING.lg, textAlign: 'center' },
              ]}
            >
              Your Journey Log Starts Here
            </Text>
            <Text
              style={[
                KIP_TYPOGRAPHY.body,
                {
                  color: colors.textSecondary,
                  textAlign: 'center',
                  marginTop: KIP_SPACING.sm,
                  maxWidth: 300,
                },
              ]}
            >
              Record a walk, run, ride, or hike. Every GPS track is saved locally in SQLite and works offline.
            </Text>
            <TactileButton
              label="Start First Journey"
              variant="primary"
              size="lg"
              icon={<PlayIcon size={16} color={colors.onPrimary} />}
              onPress={() => router.push('/(tabs)/record')}
              style={styles.emptyCta}
            />
          </View>
        }
        ListFooterComponent={
          visibleActivities.length > 0 ? (
            <Text
              style={[
                KIP_TYPOGRAPHY.footnote,
                styles.sectionFooter,
                { color: colors.textSecondary },
              ]}
            >
              Tap any journey to inspect elevation gain, average speed, and privacy visibility.
            </Text>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  listContent: {
    paddingHorizontal: KIP_SPACING.lg,
  },
  summaryCard: {
    marginTop: KIP_SPACING.xs,
    borderRadius: KIP_RADII.lg,
    padding: KIP_SPACING.section,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryMetricsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginTop: KIP_SPACING.lg,
    gap: KIP_SPACING.sm,
  },
  summaryMetricCol: {
    flex: 1,
  },
  summaryMetricValue: {
    fontSize: KIP_TYPOGRAPHY.metricValue.fontSize,
    fontWeight: '800',
    lineHeight: KIP_TYPOGRAPHY.metricValue.lineHeight,
    letterSpacing: KIP_TYPOGRAPHY.metricValue.letterSpacing,
    fontVariant: ['tabular-nums'],
  },
  summaryMetricEnd: {
    alignItems: 'flex-end',
  },
  chartWrap: {
    marginTop: KIP_SPACING.lg,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: KIP_SPACING.xs,
    marginTop: KIP_SPACING.xl,
    marginBottom: KIP_SPACING.sm,
  },
  backBtn: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: KIP_RADII.sm,
    borderWidth: KIP_BORDER_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  journeyCard: {
    borderRadius: KIP_RADII.lg,
    marginBottom: 10,
    overflow: 'hidden',
  },
  rowMetricsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.sm,
  },
  rowMetricsCol: {
    alignItems: 'flex-end',
  },
  detailDrawer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: KIP_RADII.md,
    paddingVertical: KIP_SPACING.md,
    paddingHorizontal: KIP_SPACING.sm,
  },
  detailCell: {
    flex: 1,
    alignItems: 'center',
  },
  detailLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sectionFooter: {
    paddingHorizontal: KIP_SPACING.xs,
    marginTop: KIP_SPACING.sm,
  },
  emptyBox: {
    alignItems: 'center',
    paddingTop: KIP_SPACING.xxl,
    paddingHorizontal: KIP_SPACING.lg,
  },
  emptyMascotRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCta: {
    marginTop: KIP_SPACING.xl,
    minWidth: 230,
  },
});
