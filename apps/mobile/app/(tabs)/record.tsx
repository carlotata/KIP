import React, { useCallback, useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import type { ActivityRecord } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
import { KipMascot } from '../../src/components/KipMascot';
import { KipTopoBackdrop } from '../../src/components/KipTopoBackdrop';
import {
  formatDistance,
  formatDuration,
  useKipStore,
} from '../../src/store/useKipStore';
import {
  getActiveTrackProcessor,
  startBackgroundTrackingSession,
  stopBackgroundTrackingSession,
} from '../../src/features/tracking/backgroundTracker';
import { PauseIcon, PlayIcon, StopIcon } from '../../src/components/KipIcons';
import { TactileButton, TactilePressable } from '../../src/components/KipUI';
import { notifyActivitySaved } from '../../src/services/notifications';
import { persistActivityPoint } from '../../src/database/repository';

const KIP_FAVICON = require('../../assets/kip/favicon.png');

/**
 * Journey Timer modeled after the landing page's Game Boy handheld Record screen.
 * Waits in READY state until the user taps Start on the Map (Location -> Destination)
 * or manually starts a free trip here.
 */
export default function RecordScreen() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [elapsedMs, setElapsedMs] = useState(0);
  const [saving, setSaving] = useState(false);
  const [movingMs, setMovingMs] = useState(0);
  const [liveDistanceM, setLiveDistanceM] = useState(0);
  const [liveAvgSpeedMps, setLiveAvgSpeedMps] = useState(0);
  const [liveElevationGain, setLiveElevationGain] = useState<number | null>(null);
  const [gpsNote, setGpsNote] = useState<string | null>(null);

  const activeActivity = useKipStore((s) => s.activeActivity);
  const isNavigating = useKipStore((s) => s.isNavigating);
  const setActiveActivity = useKipStore((s) => s.setActiveActivity);
  const saveCompletedActivity = useKipStore((s) => s.saveCompletedActivity);
  const activitiesCount = useKipStore((s) => s.activities.length);
  const units = useKipStore((s) => s.settings.units);
  const defaultType = useKipStore((s) => s.settings.defaultActivityType);
  const defaultVisibility = useKipStore((s) => s.settings.defaultActivityVisibility);
  const userId = useKipStore((s) => (s.user.isGuest ? null : s.user.id));

  const startAutoSession = useCallback(async () => {
    const now = Date.now();
    const id = `act_${now}`;
    const record: ActivityRecord = {
      id,
      userId,
      title: 'Offline Trip',
      type: defaultType,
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

    setActiveActivity(record);
    setElapsedMs(0);
    setMovingMs(0);
    setLiveDistanceM(0);
    setLiveAvgSpeedMps(0);
    setLiveElevationGain(null);

    setGpsNote(null);
    try {
      await startBackgroundTrackingSession({
        activityId: id,
        activityType: defaultType,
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
    } catch {
      // The timer still runs, but no points are recorded without location.
      setGpsNote('Location is off. Allow location for KIP to track your distance.');
    }
  }, [defaultType, defaultVisibility, setActiveActivity, userId]);

  // Reset displayed telemetry when idle (waiting for Start on Map or manual Start)
  useEffect(() => {
    if (!activeActivity) {
      setElapsedMs(0);
      setMovingMs(0);
      setLiveDistanceM(0);
      setLiveAvgSpeedMps(0);
      setLiveElevationGain(null);
      return;
    }
    if (activeActivity.status !== 'recording') {
      setElapsedMs(activeActivity.elapsedDurationMs);
      setMovingMs(activeActivity.movingDurationMs);
      return;
    }

    const updateMetrics = () => {
      const processor = getActiveTrackProcessor();
      const now = Date.now();
      if (processor) {
        const m = processor.getMetrics(now);
        setElapsedMs(m.elapsedDurationMs);
        setMovingMs(m.movingDurationMs);
        setLiveDistanceM(m.distanceMeters);
        setLiveAvgSpeedMps(m.averageSpeedMps);
        setLiveElevationGain(m.elevationGainMeters);
      } else {
        const dt = Math.max(0, now - activeActivity.startedAt);
        setElapsedMs(dt);
        setMovingMs(dt);
      }
    };

    updateMetrics();
    const timer = setInterval(updateMetrics, 1000);
    return () => clearInterval(timer);
  }, [activeActivity]);

  const handleTogglePause = () => {
    if (!activeActivity) {
      void startAutoSession();
      return;
    }
    const processor = getActiveTrackProcessor();
    const now = Date.now();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (activeActivity.status === 'recording') {
      processor?.pause(now);
      setActiveActivity({
        ...activeActivity,
        status: 'paused',
        elapsedDurationMs: elapsedMs,
        movingDurationMs: movingMs,
        updatedAt: now,
      });
    } else {
      const adjustedStart = now - elapsedMs;
      processor?.resume(now);
      setActiveActivity({
        ...activeActivity,
        status: 'recording',
        startedAt: adjustedStart,
        updatedAt: now,
      });
    }
  };

  const handleSaveAndReset = async () => {
    if (!activeActivity || saving) return;
    setSaving(true);
    try {
      const now = Date.now();
      const processor = getActiveTrackProcessor();
      const metrics = processor?.getMetrics(now);
      await stopBackgroundTrackingSession().catch(() => {});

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
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void notifyActivitySaved(
        completed.title,
        formatDistance(completed.distanceMeters, units),
      );
      setElapsedMs(0);
      setMovingMs(0);
      setLiveDistanceM(0);
      setLiveAvgSpeedMps(0);
      setLiveElevationGain(null);
    } finally {
      setSaving(false);
    }
  };

  const isIdle = !activeActivity;
  const isRecording = activeActivity?.status === 'recording';

  const speedDisplay =
    units === 'imperial'
      ? `${(liveAvgSpeedMps * 2.23694).toFixed(1)} mph`
      : `${(liveAvgSpeedMps * 3.6).toFixed(1)} km/h`;

  const elevationDisplay =
    liveElevationGain !== null
      ? units === 'imperial'
        ? `+${Math.round(liveElevationGain * 3.28084)} ft`
        : `+${Math.round(liveElevationGain)} m`
      : '0 m';

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          paddingTop: Math.max(insets.top + 10, 18),
        },
      ]}
    >
      <KipTopoBackdrop />

      {/* Top Handheld Status Strip */}
      <View style={styles.topRow}>
        <View style={styles.brandCluster}>
          <Image source={KIP_FAVICON} style={styles.topFavicon} />
          <View
            style={[
              styles.liveChip,
              {
                backgroundColor: isRecording
                  ? colors.primaryContainer
                  : colors.tertiaryContainer,
              },
            ]}
          >
            <View
              style={[
                styles.liveDot,
                {
                  backgroundColor: isRecording ? colors.primary : colors.accent,
                },
              ]}
            />
            <Text
              style={[
                KIP_TYPOGRAPHY.caption,
                {
                  color: isRecording
                    ? colors.onPrimaryContainer
                    : colors.onTertiaryContainer,
                },
              ]}
            >
              {isIdle
                ? 'READY'
                : isRecording
                  ? isNavigating
                    ? 'NAVIGATING'
                    : 'RECORDING'
                  : 'PAUSED'}
            </Text>
          </View>
        </View>

        <TactilePressable
          onPress={() => router.push('/(tabs)/activities')}
          haptic="selection"
          accessibilityLabel="Open saved trip logs"
          contentStyle={[
            styles.logsBtn,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderBottomColor: colors.shellShadow,
            },
          ]}
        >
          <Text
            style={[
              KIP_TYPOGRAPHY.footnote,
              KIP_TABULAR_NUMS,
              { color: colors.text, fontWeight: '800' },
            ]}
          >
            Logs ({activitiesCount})
          </Text>
        </TactilePressable>
      </View>

      {/* Handheld Lens Telemetry Card (Matches Landing Page Record Mock) */}
      <View
        style={[
          styles.handheldLens,
          {
            backgroundColor: colors.shell,
            borderColor: colors.border,
            borderBottomColor: colors.shellShadow,
          },
        ]}
      >
        <View
          style={[
            styles.innerScreen,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <KipMascot state={isRecording ? 'walking' : 'idle'} size={68} />

          <Text
            style={[styles.heroTimer, KIP_TABULAR_NUMS, { color: colors.text }]}
            accessibilityLabel={`Elapsed time ${formatDuration(elapsedMs)}`}
          >
            {formatDuration(elapsedMs)}
          </Text>

          <Text
            style={[
              styles.heroDistance,
              KIP_TABULAR_NUMS,
              { color: colors.primary },
            ]}
          >
            {formatDistance(liveDistanceM, units)}
          </Text>

          {isIdle ? (
            <Text
              style={[
                KIP_TYPOGRAPHY.footnote,
                { color: colors.textSecondary, textAlign: 'center' },
              ]}
            >
              Pick a destination on the Map and tap Start, or start a free trip below.
            </Text>
          ) : null}

          {gpsNote ? (
            <Text
              style={[
                KIP_TYPOGRAPHY.caption,
                { color: colors.accent, textAlign: 'center' },
              ]}
            >
              {gpsNote}
            </Text>
          ) : null}

          <View
            style={[
              styles.statsGrid,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.statCell}>
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  KIP_TABULAR_NUMS,
                  { color: colors.text, fontWeight: '800' },
                ]}
                numberOfLines={1}
              >
                {speedDisplay}
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  { color: colors.textSecondary, marginTop: 2 },
                ]}
              >
                SPEED
              </Text>
            </View>

            <View style={styles.statCell}>
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  KIP_TABULAR_NUMS,
                  { color: colors.text, fontWeight: '800' },
                ]}
                numberOfLines={1}
              >
                {formatDuration(movingMs)}
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  { color: colors.textSecondary, marginTop: 2 },
                ]}
              >
                MOVING
              </Text>
            </View>

            <View style={styles.statCell}>
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  KIP_TABULAR_NUMS,
                  { color: colors.text, fontWeight: '800' },
                ]}
                numberOfLines={1}
              >
                {elevationDisplay}
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.caption,
                  { color: colors.textSecondary, marginTop: 2 },
                ]}
              >
                ELEV
              </Text>
            </View>
          </View>
        </View>

        {/* Direct 2-Button Tactile Deck */}
        {isIdle ? (
          <View style={styles.controlsRow}>
            <TactileButton
              label="Open Map"
              variant="secondary"
              size="lg"
              onPress={() => router.push('/(tabs)')}
              style={{ flex: 1 }}
            />
            <TactileButton
              label="Start Trip"
              variant="primary"
              size="lg"
              icon={<PlayIcon size={18} color={colors.onPrimary} />}
              onPress={() => void startAutoSession()}
              style={{ flex: 1.15 }}
            />
          </View>
        ) : (
          <View style={styles.controlsRow}>
            <TactileButton
              label={isRecording ? 'Pause' : 'Resume'}
              variant="secondary"
              size="lg"
              icon={
                isRecording ? (
                  <PauseIcon size={18} color={colors.text} />
                ) : (
                  <PlayIcon size={18} color={colors.text} />
                )
              }
              onPress={handleTogglePause}
              style={{ flex: 1 }}
            />
            <TactileButton
              label="Save & Stop"
              variant="primary"
              size="lg"
              icon={<StopIcon size={16} color={colors.onPrimary} />}
              onPress={() => void handleSaveAndReset()}
              style={{ flex: 1.15 }}
            />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: KIP_SPACING.lg,
    paddingBottom: KIP_SPACING.md,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topFavicon: {
    width: 32,
    height: 32,
    borderRadius: 9,
  },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: KIP_RADII.sm,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  logsBtn: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: KIP_RADII.sm,
    borderWidth: KIP_BORDER_WIDTH,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handheldLens: {
    flex: 1,
    marginTop: KIP_SPACING.md,
    borderRadius: KIP_RADII.xl,
    borderWidth: KIP_BORDER_WIDTH,
    borderBottomWidth: 4,
    padding: KIP_SPACING.lg,
    justifyContent: 'space-between',
    gap: KIP_SPACING.lg,
  },
  innerScreen: {
    flex: 1,
    borderRadius: KIP_RADII.lg,
    borderWidth: KIP_BORDER_WIDTH,
    padding: KIP_SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  heroTimer: {
    fontSize: 52,
    fontWeight: '800',
    lineHeight: 58,
    letterSpacing: -1.6,
  },
  heroDistance: {
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 30,
    letterSpacing: -0.4,
  },
  statsGrid: {
    width: '100%',
    flexDirection: 'row',
    borderRadius: KIP_RADII.md,
    borderWidth: 1.5,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginTop: 8,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
