import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import type { ActivityRecord, ActivityType } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TOUCH_TARGET,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
import { KipTopoBackdrop } from '../../src/components/KipTopoBackdrop';
import {
  ACTIVITY_TYPE_LABELS,
  formatDistance,
  formatDuration,
  useKipStore,
} from '../../src/store/useKipStore';
import {
  getActiveTrackProcessor,
  startBackgroundTrackingSession,
  stopBackgroundTrackingSession,
} from '../../src/features/tracking/backgroundTracker';
import {
  ChevronDownIcon,
  CloseIcon,
  PauseIcon,
  PlayIcon,
  RouteIcon,
  StopIcon,
} from '../../src/components/KipIcons';
import { TactilePressable } from '../../src/components/KipUI';
import { notifyActivitySaved } from '../../src/services/notifications';
import { persistActivityPoint } from '../../src/database/repository';

const TYPES: ActivityType[] = ['walking', 'running', 'cycling', 'hiking', 'outdoor'];

function getGpsSignalMeta(
  accuracyMeters: number | null,
  colors: {
    success: string;
    primary: string;
    warning: string;
    danger: string;
    textTertiary: string;
  },
): { activeBars: number; color: string; label: string } {
  if (accuracyMeters === null) {
    return { activeBars: 0, color: colors.textTertiary, label: 'GPS' };
  }
  if (accuracyMeters <= 10) {
    return {
      activeBars: 4,
      color: colors.success,
      label: `±${Math.round(accuracyMeters)}m`,
    };
  }
  if (accuracyMeters <= 25) {
    return {
      activeBars: 3,
      color: colors.primary,
      label: `±${Math.round(accuracyMeters)}m`,
    };
  }
  if (accuracyMeters <= 50) {
    return {
      activeBars: 2,
      color: colors.warning,
      label: `±${Math.round(accuracyMeters)}m`,
    };
  }
  return {
    activeBars: 1,
    color: colors.danger,
    label: `±${Math.round(accuracyMeters)}m`,
  };
}

export default function RecordScreen() {
  const { colors, floatingShadow } = useKipTheme();
  const insets = useSafeAreaInsets();

  const [selectedType, setSelectedType] = useState<ActivityType>('walking');
  const [showSportPicker, setShowSportPicker] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [movingMs, setMovingMs] = useState(0);
  const [liveDistanceM, setLiveDistanceM] = useState(0);
  const [liveAvgSpeedMps, setLiveAvgSpeedMps] = useState(0);
  const [liveElevationGain, setLiveElevationGain] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeActivity = useKipStore((s) => s.activeActivity);
  const setActiveActivity = useKipStore((s) => s.setActiveActivity);
  const saveCompletedActivity = useKipStore((s) => s.saveCompletedActivity);
  const gpsAccuracyMeters = useKipStore((s) => s.gpsAccuracyMeters);
  const units = useKipStore((s) => s.settings.units);
  const defaultVisibility = useKipStore((s) => s.settings.defaultActivityVisibility);
  const userId = useKipStore((s) => (s.user.isGuest ? null : s.user.id));

  useEffect(() => {
    if (!activeActivity || activeActivity.status !== 'recording') return;
    const timer = setInterval(() => {
      const processor = getActiveTrackProcessor();
      if (processor) {
        const m = processor.getMetrics(Date.now());
        setElapsedMs(m.elapsedDurationMs);
        setMovingMs(m.movingDurationMs);
        setLiveDistanceM(m.distanceMeters);
        setLiveAvgSpeedMps(m.averageSpeedMps);
        setLiveElevationGain(m.elevationGainMeters);
      } else {
        const dt = Date.now() - activeActivity.startedAt;
        setElapsedMs(dt);
        setMovingMs(dt);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [activeActivity]);

  useEffect(() => {
    if (!confirmFinish) return;
    const timeout = setTimeout(() => setConfirmFinish(false), 5000);
    return () => clearTimeout(timeout);
  }, [confirmFinish]);

  const handleStart = async () => {
    setErrorMsg(null);
    setShowSportPicker(false);
    setConfirmFinish(false);
    const now = Date.now();
    const id = `act_${now}`;
    const record: ActivityRecord = {
      id,
      userId,
      title: `${ACTIVITY_TYPE_LABELS[selectedType]} Journey`,
      type: selectedType,
      status: 'recording',
      visibility: defaultVisibility,
      startedAt: now,
      endedAt: null,
      distanceMeters: 0,
      elapsedDurationMs: 0,
      movingDurationMs: 0,
      averageSpeedMps: 0,
      maxSpeedMps: 0,
      elevationGainMeters: null,
      elevationLossMeters: null,
      startLat: null,
      startLng: null,
      endLat: null,
      endLng: null,
      destinationId: null,
      arrivedAtDestination: false,
      routePolyline: null,
      notes: null,
      updatedAt: now,
      deletedAt: null,
      syncVersion: 1,
    };

    try {
      await startBackgroundTrackingSession({
        activityId: id,
        activityType: selectedType,
        startedAt: now,
        sink: {
          onAcceptedSample: async (activityId, sample, snapshot) => {
            await persistActivityPoint(
              activityId,
              snapshot.acceptedPointsCount,
              sample,
              JSON.stringify(snapshot),
            );
          },
        },
      });
      setActiveActivity(record);
      setElapsedMs(0);
      setMovingMs(0);
      setLiveDistanceM(0);
      setLiveAvgSpeedMps(0);
      setLiveElevationGain(null);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start GPS tracking.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
  };

  const handleTogglePause = () => {
    if (!activeActivity) return;
    setConfirmFinish(false);
    const processor = getActiveTrackProcessor();
    const now = Date.now();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (activeActivity.status === 'recording') {
      processor?.pause(now);
      setActiveActivity({ ...activeActivity, status: 'paused', updatedAt: now });
    } else {
      processor?.resume(now);
      setActiveActivity({ ...activeActivity, status: 'recording', updatedAt: now });
    }
  };

  const handleFinish = async () => {
    if (!activeActivity) return;
    if (activeActivity.status === 'recording' && !confirmFinish) {
      setConfirmFinish(true);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      return;
    }

    setConfirmFinish(false);
    const now = Date.now();
    const processor = getActiveTrackProcessor();
    const metrics = processor?.getMetrics(now);
    await stopBackgroundTrackingSession();

    const completed: ActivityRecord = {
      ...activeActivity,
      status: 'completed',
      endedAt: now,
      distanceMeters: metrics?.distanceMeters ?? liveDistanceM,
      elapsedDurationMs: metrics?.elapsedDurationMs ?? elapsedMs,
      movingDurationMs: metrics?.movingDurationMs ?? movingMs,
      averageSpeedMps: metrics?.averageSpeedMps ?? liveAvgSpeedMps,
      maxSpeedMps: metrics?.maxSpeedMps ?? liveAvgSpeedMps,
      elevationGainMeters: metrics?.elevationGainMeters ?? liveElevationGain,
      elevationLossMeters: metrics?.elevationLossMeters ?? null,
      updatedAt: now,
    };

    saveCompletedActivity(completed);
    setElapsedMs(0);
    setMovingMs(0);
    setLiveDistanceM(0);
    setLiveAvgSpeedMps(0);
    setLiveElevationGain(null);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    void notifyActivitySaved(completed.title, formatDistance(completed.distanceMeters, units));
  };

  const isRecording = activeActivity?.status === 'recording';
  const isPaused = activeActivity?.status === 'paused';
  const activeSport = activeActivity?.type ?? selectedType;

  const speedDisplay =
    units === 'imperial'
      ? `${(liveAvgSpeedMps * 2.23694).toFixed(1)} mph`
      : `${(liveAvgSpeedMps * 3.6).toFixed(1)} km/h`;

  const elevationDisplay =
    liveElevationGain !== null
      ? units === 'imperial'
        ? `+${Math.round(liveElevationGain * 3.28084)} ft`
        : `+${Math.round(liveElevationGain)} m`
      : '—';

  const signal = getGpsSignalMeta(gpsAccuracyMeters, colors);
  const barHeights = [6, 10, 14, 18];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <KipTopoBackdrop />
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: Math.max(insets.top + 10, 18) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Bar: Expressive Sport Selector Chip + 4-Bar GPS Signal Chip */}
        <View style={styles.topBar}>
          <TactilePressable
            onPress={() => {
              if (!activeActivity) {
                setShowSportPicker((prev) => !prev);
              }
            }}
            disabled={Boolean(activeActivity)}
            haptic="selection"
            scaleTo={0.95}
            accessibilityRole="button"
            accessibilityLabel={`Activity sport: ${ACTIVITY_TYPE_LABELS[activeSport]}${activeActivity ? '' : '. Tap to change sport'}`}
            contentStyle={[
              styles.sportPill,
              {
                backgroundColor: colors.secondaryContainer,
              },
            ]}
          >
            {isRecording ? (
              <View
                style={[styles.livePulseDot, { backgroundColor: colors.danger }]}
              />
            ) : (
              <RouteIcon size={17} color={colors.onSecondaryContainer} />
            )}
            <Text
              style={[
                KIP_TYPOGRAPHY.subhead,
                { color: colors.onSecondaryContainer, fontWeight: '700' },
              ]}
            >
              {ACTIVITY_TYPE_LABELS[activeSport]}
            </Text>
            {!activeActivity ? (
              <ChevronDownIcon size={15} color={colors.onSecondaryContainer} />
            ) : null}
          </TactilePressable>

          <View
            accessible
            accessibilityLabel={
              gpsAccuracyMeters !== null
                ? `GPS signal ${signal.activeBars} of 4 bars, accuracy plus or minus ${Math.round(gpsAccuracyMeters)} meters`
                : 'GPS signal standby'
            }
            style={[
              styles.gpsPill,
              {
                backgroundColor: colors.surfaceContainerLow,
              },
            ]}
          >
            <View style={styles.signalBars}>
              {barHeights.map((h, idx) => {
                const filled = idx < signal.activeBars;
                return (
                  <View
                    key={h}
                    style={[
                      styles.signalBar,
                      {
                        height: h,
                        backgroundColor: filled
                          ? signal.color
                          : colors.outlineVariant,
                      },
                    ]}
                  />
                );
              })}
            </View>
            <Text
              style={[
                KIP_TYPOGRAPHY.footnote,
                KIP_TABULAR_NUMS,
                {
                  color: signal.activeBars > 0 ? signal.color : colors.textSecondary,
                  fontWeight: '700',
                },
              ]}
              maxFontSizeMultiplier={1.2}
            >
              {signal.label}
            </Text>
          </View>
        </View>

        {/* Expandable Inline Sport Picker */}
        {!activeActivity && showSportPicker ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sportPickerRow}
            accessibilityRole="tablist"
          >
            {TYPES.map((type) => {
              const selected = type === selectedType;
              return (
                <TactilePressable
                  key={type}
                  onPress={() => {
                    setSelectedType(type);
                    setShowSportPicker(false);
                  }}
                  haptic="selection"
                  scaleTo={0.95}
                  accessibilityRole="tab"
                  accessibilityLabel={ACTIVITY_TYPE_LABELS[type]}
                  accessibilityState={{ selected }}
                  contentStyle={[
                    styles.sportOptionPill,
                    {
                      backgroundColor: selected
                        ? colors.primary
                        : colors.surfaceContainerLow,
                    },
                  ]}
                >
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.subhead,
                      {
                        color: selected ? colors.onPrimary : colors.text,
                        fontWeight: '700',
                      },
                    ]}
                  >
                    {ACTIVITY_TYPE_LABELS[type]}
                  </Text>
                </TactilePressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Monumental Outdoor Telemetry Cockpit */}
        <View style={styles.cockpitCenter}>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: isRecording
                  ? colors.dangerMuted
                  : isPaused
                    ? colors.tertiaryContainer
                    : colors.surfaceContainerLow,
              },
            ]}
          >
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: isRecording
                    ? colors.danger
                    : isPaused
                      ? colors.tertiary
                      : colors.primary,
                },
              ]}
            />
            <Text
              style={[
                KIP_TYPOGRAPHY.caption,
                {
                  color: isRecording
                    ? colors.danger
                    : isPaused
                      ? colors.onTertiaryContainer
                      : colors.textSecondary,
                  letterSpacing: 0.7,
                },
              ]}
            >
              {isRecording
                ? 'RECORDING OFFLINE'
                : isPaused
                  ? 'PAUSED'
                  : 'READY · OFFLINE SQLITE'}
            </Text>
          </View>

          {/* 60pt Tabular Duration Hero */}
          <View style={styles.durationBlock}>
            <Text
              style={[
                {
                  fontSize: KIP_TYPOGRAPHY.metricHero.fontSize,
                  fontWeight: KIP_TYPOGRAPHY.metricHero.fontWeight,
                  lineHeight: KIP_TYPOGRAPHY.metricHero.lineHeight,
                  letterSpacing: KIP_TYPOGRAPHY.metricHero.letterSpacing,
                },
                KIP_TABULAR_NUMS,
                { color: colors.text },
              ]}
              accessibilityLabel={`Duration ${formatDuration(elapsedMs)}`}
            >
              {formatDuration(elapsedMs)}
            </Text>
            <Text
              style={[
                KIP_TYPOGRAPHY.caption,
                styles.metricCaption,
                { color: colors.textSecondary },
              ]}
            >
              DURATION
            </Text>
          </View>

          {/* High-Contrast Distance Metric */}
          <View style={styles.distanceBlock}>
            <Text
              style={[
                styles.distanceValue,
                KIP_TABULAR_NUMS,
                { color: colors.primary },
              ]}
              accessibilityLabel={`Distance ${formatDistance(liveDistanceM, units)}`}
            >
              {formatDistance(liveDistanceM, units)}
            </Text>
            <Text
              style={[
                KIP_TYPOGRAPHY.caption,
                styles.metricCaption,
                { color: colors.textSecondary },
              ]}
            >
              DISTANCE
            </Text>
          </View>

          {/* Material 3 Tonal 3-Column Telemetry Surface */}
          <View
            style={[
              styles.metricsSurface,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: KIP_BORDER_WIDTH,
                borderBottomWidth: 3,
                borderBottomColor: colors.shellShadow,
              },
            ]}
          >
            <View style={styles.railCol}>
              <Text
                style={[
                  KIP_TYPOGRAPHY.headline,
                  KIP_TABULAR_NUMS,
                  { color: colors.text, fontWeight: '700' },
                ]}
                numberOfLines={1}
              >
                {speedDisplay}
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  styles.railLabel,
                  { color: colors.textSecondary },
                ]}
              >
                AVG SPEED
              </Text>
            </View>

            <View style={styles.railCol}>
              <Text
                style={[
                  KIP_TYPOGRAPHY.headline,
                  KIP_TABULAR_NUMS,
                  { color: colors.text, fontWeight: '700' },
                ]}
                numberOfLines={1}
              >
                {formatDuration(movingMs)}
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  styles.railLabel,
                  { color: colors.textSecondary },
                ]}
              >
                MOVING
              </Text>
            </View>

            <View style={styles.railCol}>
              <Text
                style={[
                  KIP_TYPOGRAPHY.headline,
                  KIP_TABULAR_NUMS,
                  { color: colors.text, fontWeight: '700' },
                ]}
                numberOfLines={1}
              >
                {elevationDisplay}
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  styles.railLabel,
                  { color: colors.textSecondary },
                ]}
              >
                ELEV GAIN
              </Text>
            </View>
          </View>

          {errorMsg ? (
            <View
              style={[
                styles.errorBanner,
                { backgroundColor: colors.dangerMuted },
              ]}
            >
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  { color: colors.danger, flex: 1 },
                ]}
              >
                {errorMsg}
              </Text>
              <TactilePressable
                onPress={() => setErrorMsg(null)}
                haptic="light"
                accessibilityRole="button"
                accessibilityLabel="Dismiss tracking error"
                contentStyle={styles.dismissErrorBtn}
              >
                <CloseIcon size={16} color={colors.danger} />
              </TactilePressable>
            </View>
          ) : null}
        </View>

        {/* Bottom Thumb-Zone Expressive Extended FAB / Split Controls */}
        <View style={styles.actionDock}>
          {!activeActivity ? (
            <View style={styles.idleDockWrap}>
              <TactilePressable
                onPress={handleStart}
                haptic="medium"
                scaleTo={0.94}
                accessibilityRole="button"
                accessibilityLabel={`Start ${ACTIVITY_TYPE_LABELS[selectedType]} recording`}
                contentStyle={[
                  styles.startPillBtn,
                  { backgroundColor: colors.primary },
                  floatingShadow,
                ]}
              >
                <PlayIcon size={24} color={colors.onPrimary} />
                <Text
                  style={[
                    styles.startPillLabel,
                    { color: colors.onPrimary },
                  ]}
                >
                  Start Recording
                </Text>
              </TactilePressable>
              <Text
                style={[
                  KIP_TYPOGRAPHY.footnote,
                  { color: colors.textSecondary },
                ]}
              >
                Background GPS tracks offline in local SQLite
              </Text>
            </View>
          ) : (
            <View style={styles.activeDockWrap}>
              {confirmFinish ? (
                <Text
                  style={[
                    KIP_TYPOGRAPHY.footnote,
                    { color: colors.tertiary, textAlign: 'center', fontWeight: '600' },
                  ]}
                >
                  Tap Confirm again to stop GPS & save journey
                </Text>
              ) : null}

              <View style={styles.activeControlsRow}>
                <TactilePressable
                  onPress={handleTogglePause}
                  haptic="light"
                  scaleTo={0.94}
                  accessibilityRole="button"
                  accessibilityLabel={isRecording ? 'Pause recording' : 'Resume recording'}
                  style={styles.dockBtnFlex}
                  contentStyle={[
                    styles.activeDockBtn,
                    {
                      backgroundColor: colors.secondaryContainer,
                    },
                  ]}
                >
                  {isRecording ? (
                    <PauseIcon size={22} color={colors.onSecondaryContainer} />
                  ) : (
                    <PlayIcon size={22} color={colors.onSecondaryContainer} />
                  )}
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.headline,
                      { color: colors.onSecondaryContainer, fontWeight: '700' },
                    ]}
                  >
                    {isRecording ? 'Pause' : 'Resume'}
                  </Text>
                </TactilePressable>

                <TactilePressable
                  onPress={handleFinish}
                  haptic="medium"
                  scaleTo={0.94}
                  accessibilityRole="button"
                  accessibilityLabel={
                    confirmFinish
                      ? 'Confirm finish and save recording'
                      : 'Finish and save recording'
                  }
                  style={styles.dockBtnFlex}
                  contentStyle={[
                    styles.activeDockBtn,
                    {
                      backgroundColor: confirmFinish
                        ? colors.danger
                        : colors.tertiary,
                    },
                    floatingShadow,
                  ]}
                >
                  <StopIcon size={18} color={colors.onTertiary} />
                  <Text
                    style={[
                      KIP_TYPOGRAPHY.headline,
                      { color: colors.onTertiary, fontWeight: '700' },
                    ]}
                  >
                    {confirmFinish ? 'Confirm' : 'Finish'}
                  </Text>
                </TactilePressable>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: KIP_SPACING.lg,
    paddingBottom: KIP_SPACING.xl,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: KIP_SPACING.md,
  },
  sportPill: {
    minHeight: KIP_TOUCH_TARGET,
    paddingHorizontal: 16,
    borderRadius: KIP_RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  livePulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  gpsPill: {
    minHeight: KIP_TOUCH_TARGET,
    paddingHorizontal: 14,
    borderRadius: KIP_RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  signalBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2.5,
    height: 18,
  },
  signalBar: {
    width: 3.5,
    borderRadius: 2,
  },
  sportPickerRow: {
    gap: KIP_SPACING.sm,
    paddingTop: KIP_SPACING.md,
  },
  sportOptionPill: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: KIP_RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cockpitCenter: {
    alignItems: 'center',
    paddingVertical: KIP_SPACING.xl,
    gap: KIP_SPACING.lg,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: KIP_RADII.pill,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  durationBlock: {
    alignItems: 'center',
  },
  distanceBlock: {
    alignItems: 'center',
  },
  distanceValue: {
    fontSize: 36,
    fontWeight: '800',
    lineHeight: 42,
    letterSpacing: -0.8,
  },
  metricCaption: {
    marginTop: 4,
    letterSpacing: 1,
  },
  metricsSurface: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: KIP_RADII.xl,
    paddingVertical: 18,
    paddingHorizontal: KIP_SPACING.sm,
  },
  railCol: {
    flex: 1,
    alignItems: 'center',
  },
  railLabel: {
    marginTop: 4,
    letterSpacing: 0.5,
  },
  errorBanner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.sm,
    paddingLeft: KIP_SPACING.lg,
    paddingRight: KIP_SPACING.xs,
    paddingVertical: 6,
    borderRadius: KIP_RADII.md,
  },
  dismissErrorBtn: {
    width: KIP_TOUCH_TARGET,
    height: KIP_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionDock: {
    paddingTop: KIP_SPACING.sm,
  },
  idleDockWrap: {
    alignItems: 'center',
    gap: KIP_SPACING.md,
  },
  startPillBtn: {
    minHeight: 62,
    width: '100%',
    borderRadius: KIP_RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  startPillLabel: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  activeDockWrap: {
    gap: KIP_SPACING.md,
  },
  activeControlsRow: {
    flexDirection: 'row',
    gap: KIP_SPACING.md,
  },
  dockBtnFlex: {
    flex: 1,
  },
  activeDockBtn: {
    minHeight: 58,
    borderRadius: KIP_RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
