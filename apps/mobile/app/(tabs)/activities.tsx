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
  KIP_HAIRLINE,
  KIP_ICON_BADGE_COLORS,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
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
} from '../../src/components/KipIcons';
import {
  InsetRow,
  KipBadge,
  LargeTitleHeader,
  TactileButton,
} from '../../src/components/KipUI';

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

function formatVisibility(visibility: ActivityRecord['visibility']): string {
  if (visibility === 'followers') return 'Followers';
  if (visibility === 'public') return 'Public';
  return 'Private';
}

function getActivityBadgeStyle(type: ActivityType): {
  bg: string;
  icon: React.ReactNode;
} {
  switch (type) {
    case 'running':
      return {
        bg: KIP_ICON_BADGE_COLORS.record,
        icon: <FlameIcon size={16} color="#FFFFFF" />,
      };
    case 'cycling':
      return {
        bg: KIP_ICON_BADGE_COLORS.maps,
        icon: <RouteIcon size={16} color="#FFFFFF" />,
      };
    case 'hiking':
      return {
        bg: KIP_ICON_BADGE_COLORS.ai,
        icon: <MountainIcon size={16} color="#FFFFFF" />,
      };
    case 'outdoor':
      return {
        bg: KIP_ICON_BADGE_COLORS.privacy,
        icon: <CompassIcon size={16} color="#FFFFFF" />,
      };
    case 'walking':
    default:
      return {
        bg: KIP_ICON_BADGE_COLORS.explore,
        icon: <ActivityIcon size={16} color="#FFFFFF" />,
      };
  }
}

export default function ActivitiesScreen() {
  const { colors, isDark, reduceMotion } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const activities = useKipStore((s) => s.activities);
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
    ({ item, index }: { item: ActivityRecord; index: number }) => {
      const isFirst = index === 0;
      const isLast = index === visibleActivities.length - 1;
      const isExpanded = expandedId === item.id;
      const badge = getActivityBadgeStyle(item.type);
      const dateStr = new Date(item.startedAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      });

      return (
        <View
          style={[
            styles.groupedRowShell,
            {
              backgroundColor: colors.surface,
              borderColor: isDark ? 'transparent' : colors.separator,
              borderLeftWidth: isDark ? 0 : KIP_HAIRLINE,
              borderRightWidth: isDark ? 0 : KIP_HAIRLINE,
              borderTopWidth: !isDark && isFirst ? KIP_HAIRLINE : 0,
              borderBottomWidth: !isDark && isLast ? KIP_HAIRLINE : 0,
              borderTopLeftRadius: isFirst ? KIP_RADII.lg : 0,
              borderTopRightRadius: isFirst ? KIP_RADII.lg : 0,
              borderBottomLeftRadius: isLast ? KIP_RADII.lg : 0,
              borderBottomRightRadius: isLast ? KIP_RADII.lg : 0,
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
              isExpanded ? 'Double tap to collapse journey details' : 'Double tap to inspect elevation, speed, and privacy'
            }
            rightAccessory={
              <View style={styles.rowMetricsWrap}>
                <View style={styles.rowMetricsCol}>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.body,
                      KIP_TABULAR_NUMS,
                      { color: colors.tint, fontWeight: '600' },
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
                  <ChevronDownIcon size={15} color={colors.tint} />
                ) : (
                  <ChevronRightIcon size={15} color={colors.textTertiary} />
                )}
              </View>
            }
          >
            {isExpanded ? (
              <View
                style={[
                  styles.detailDrawer,
                  {
                    backgroundColor: colors.surfaceElevated,
                    borderColor: colors.separator,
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
                      { color: colors.text, fontWeight: '600', marginTop: 3 },
                    ]}
                  >
                    {item.elevationGainMeters !== null
                      ? units === 'imperial'
                        ? `+${Math.round(item.elevationGainMeters * 3.28084)} ft`
                        : `+${Math.round(item.elevationGainMeters)} m`
                      : '—'}
                  </Text>
                </View>

                <View
                  style={[styles.detailDivider, { backgroundColor: colors.separator }]}
                />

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
                      { color: colors.text, fontWeight: '600', marginTop: 3 },
                    ]}
                  >
                    {formatSpeed(item.averageSpeedMps, units)}
                  </Text>
                </View>

                <View
                  style={[styles.detailDivider, { backgroundColor: colors.separator }]}
                />

                <View style={styles.detailCell}>
                  <View style={styles.detailLabelRow}>
                    <ShieldIcon size={13} color={colors.accent} />
                    <Text
                      style={[KIP_TYPOGRAPHY.caption, { color: colors.textSecondary }]}
                      maxFontSizeMultiplier={1.25}
                    >
                      PRIVACY
                    </Text>
                  </View>
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.body,
                      { color: colors.text, fontWeight: '600', marginTop: 3 },
                    ]}
                  >
                    {formatVisibility(item.visibility)}
                  </Text>
                </View>
              </View>
            ) : null}
          </InsetRow>

          {!isLast ? (
            <View
              style={[
                styles.insetDivider,
                { backgroundColor: colors.separator },
              ]}
            />
          ) : null}
        </View>
      );
    },
    [
      colors.accent,
      colors.separator,
      colors.surface,
      colors.surfaceElevated,
      colors.text,
      colors.textSecondary,
      colors.textTertiary,
      colors.tint,
      expandedId,
      isDark,
      toggleExpand,
      units,
      visibleActivities.length,
    ],
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={visibleActivities}
        keyExtractor={(item) => item.id}
        renderItem={renderActivityItem}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom, KIP_SPACING.lg) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            <LargeTitleHeader
              title="History"
              rightAccessory={<KipBadge label="On Device" tone="neutral" />}
            />

            {/* 7-Day Activity Summary Surface */}
            <View
              style={[
                styles.summaryCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: isDark ? 'transparent' : colors.separator,
                  borderWidth: isDark ? 0 : KIP_HAIRLINE,
                },
              ]}
            >
              <View style={styles.summaryTop}>
                <Text
                  accessibilityRole="header"
                  style={[KIP_TYPOGRAPHY.headline, { color: colors.text }]}
                >
                  Last 7 Days
                </Text>
                <Text
                  style={[
                    KIP_TYPOGRAPHY.footnote,
                    KIP_TABULAR_NUMS,
                    { color: colors.textSecondary },
                  ]}
                >
                  {weeklyStats.count === 1
                    ? '1 journey'
                    : `${weeklyStats.count} journeys`}
                </Text>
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
                    style={[styles.summaryMetricValue, { color: colors.tint }]}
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

              {/* 7-Day Rounded-Cap Bar Chart with Subtle Gridline */}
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
                    stroke={colors.separator}
                    strokeWidth={1}
                    strokeDasharray="3 4"
                  />
                  <Line
                    x1={8}
                    y1={60}
                    x2={272}
                    y2={60}
                    stroke={colors.separator}
                    strokeWidth={1}
                  />
                  {weeklyStats.byDay.map((meters, idx) => {
                    const barH =
                      meters > 0
                        ? Math.max(10, Math.round((meters / weeklyStats.maxDay) * 50))
                        : 6;
                    const x = idx * 40 + 11;
                    const y = 60 - barH;
                    return (
                      <React.Fragment key={idx}>
                        <Rect
                          x={x}
                          y={y}
                          width={18}
                          height={barH}
                          rx={6}
                          fill={meters > 0 ? colors.tint : colors.surfaceElevated}
                        />
                        <SvgText
                          x={x + 9}
                          y={79}
                          fontSize="11"
                          fontWeight="600"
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
              <Text
                accessibilityRole="header"
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  styles.sectionLabel,
                  { color: colors.textSecondary },
                ]}
              >
                RECORDED JOURNEYS
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <KipMascot state="idle" size={88} />
            <Text
              style={[
                KIP_TYPOGRAPHY.title2,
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
              icon={<PlayIcon size={16} color={colors.textInverse} />}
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
    borderRadius: 18,
    padding: KIP_SPACING.lg,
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
    fontWeight: KIP_TYPOGRAPHY.metricValue.fontWeight,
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
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: KIP_SPACING.lg,
    marginTop: KIP_SPACING.xl,
    marginBottom: KIP_SPACING.sm,
  },
  groupedRowShell: {
    overflow: 'hidden',
  },
  insetDivider: {
    height: KIP_HAIRLINE,
    marginLeft: 58,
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
    borderWidth: KIP_HAIRLINE,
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
  detailDivider: {
    width: KIP_HAIRLINE,
    height: 28,
  },
  sectionFooter: {
    paddingHorizontal: KIP_SPACING.lg,
    marginTop: KIP_SPACING.sm,
  },
  emptyBox: {
    alignItems: 'center',
    paddingTop: KIP_SPACING.xxl + KIP_SPACING.sm,
    paddingHorizontal: KIP_SPACING.lg,
  },
  emptyCta: {
    marginTop: KIP_SPACING.xl,
    minWidth: 230,
  },
});
