import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import type { ActivityRecord } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import {
  KIP_RADII,
  KIP_SPACING,
  KIP_TAB_BAR_CLEARANCE,
  KIP_TABULAR_NUMS,
  KIP_TYPOGRAPHY,
} from '../../src/theme/tokens';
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
import { persistActivityPoint } from '../../src/database/repository';

/**
 * Clean, flat Journey Timer with zero nested containers.
 */
export default function RecordScreen() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ autostart?: string }>();
  const autoStart = Array.isArray(params.autostart) ? params.autostart[0] : params.autostart;
  const autoStartHandledRef = useRef(false);

  const [elapsedMs, setElapsedMs] = useState(0);
  const [saving, setSaving] = useState(false);
  const [liveDistanceM, setLiveDistanceM] = useState(0);
  const [movingMs, setMovingMs] = useState(0);
  const [liveAvgSpeedMps, setLiveAvgSpeedMps] = useState(0);
  const [liveElevationGain, setLiveElevationGain] = useState<number | null>(null);
  const [gpsNote, setGpsNote] = useState<string | null>(null);

  const activeActivity = useKipStore((s) => s.activeActivity);
  const setActiveActivity = useKipStore((s) => s.setActiveActivity);
  const saveCompletedActivity = useKipStore((s) => s.saveCompletedActivity);
  const currentLocation = useKipStore((s) => s.currentLocation);
  const units = useKipStore((s) => s.settings.units);
  const defaultType = useKipStore((s) => s.settings.defaultActivityType);
  const defaultVisibility = useKipStore((s) => s.settings.defaultActivityVisibility);
  const userId = useKipStore((s) => (s.user.isGuest ? null : s.user.id));
  const activeDestinationName = useKipStore((s) => s.activeDestinationName);
  const isNavigating = useKipStore((s) => s.isNavigating);
  const activitiesCount = useKipStore((s) => s.activities.length);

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
      startLat: currentLocation?.latitude ?? null,
      startLng: currentLocation?.longitude ?? null,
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
      setGpsNote('Location is off — timer is running without GPS distance.');
    }
  }, [currentLocation, defaultType, defaultVisibility, setActiveActivity, userId]);

  // Home-screen widget "Start Trip" opens kip://record?autostart=1.
  // Start one trip, then clear the flag so a later stop does not restart it.
  useEffect(() => {
    if (autoStart !== '1') {
      autoStartHandledRef.current = false;
      return;
    }
    if (activeActivity || autoStartHandledRef.current) return;
    autoStartHandledRef.current = true;
    void startAutoSession();
    try {
      router.setParams({ autostart: '' });
    } catch {
      // Ignore on routers that cannot update params.
    }
  }, [activeActivity, autoStart, router, startAutoSession]);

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
    const id = setInterval(updateMetrics, 1000);
    return () => clearInterval(id);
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
      processor?.resume(now);
      setActiveActivity({
        ...activeActivity,
        status: 'recording',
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
      // Stop tracking cleanly without prompting for any permission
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
        endLat: currentLocation?.latitude ?? activeActivity.endLat ?? null,
        endLng: currentLocation?.longitude ?? activeActivity.endLng ?? null,
        updatedAt: now,
      };

      saveCompletedActivity(completed);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setElapsedMs(0);
      setMovingMs(0);
      setLiveDistanceM(0);
      setLiveAvgSpeedMps(0);
      setLiveElevationGain(null);
      setGpsNote(null);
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
          paddingTop: Math.max(insets.top + 12, 18),
          paddingBottom: Math.max(insets.bottom, 16) + KIP_TAB_BAR_CLEARANCE,
        },
      ]}
    >
      {/* Compact Header (uniform with Packs) */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[KIP_TYPOGRAPHY.title1, { color: colors.text }]}>
            Record
          </Text>
          <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.textSecondary, marginTop: 2 }]}>
            {isIdle
              ? 'Ready to track offline'
              : isRecording
                ? isNavigating && activeDestinationName
                  ? `Navigating to ${activeDestinationName}`
                  : 'Recording GPS trip…'
                : 'Paused'}
          </Text>
        </View>
        <TactilePressable
          onPress={() => router.push('/(tabs)/activities')}
          haptic="selection"
          accessibilityLabel="Open saved trip logs"
          contentStyle={[
            styles.logsChip,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[KIP_TYPOGRAPHY.caption, KIP_TABULAR_NUMS, { color: colors.text }]}>
            Logs ({activitiesCount})
          </Text>
        </TactilePressable>
      </View>

      {/* Hero Timer + Distance (flat, zero nested boxes) */}
      <View style={styles.heroCenter}>
        <Text
          style={[
            styles.timerText,
            KIP_TABULAR_NUMS,
            { color: isRecording ? colors.primary : colors.text },
          ]}
        >
          {formatDuration(elapsedMs)}
        </Text>
        <Text
          style={[
            KIP_TYPOGRAPHY.title1,
            KIP_TABULAR_NUMS,
            { color: colors.textSecondary, marginTop: KIP_SPACING.xs },
          ]}
        >
          {formatDistance(liveDistanceM, units)}
        </Text>

        {/* Single clean inline metrics row */}
        <View style={[styles.metricsRow, { borderColor: colors.border }]}>
          <View style={styles.metricCol}>
            <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.textTertiary }]}>
              Speed
            </Text>
            <Text style={[KIP_TYPOGRAPHY.headline, KIP_TABULAR_NUMS, { color: colors.text }]}>
              {speedDisplay}
            </Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: colors.border }]} />
          <View style={styles.metricCol}>
            <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.textTertiary }]}>
              Elevation
            </Text>
            <Text style={[KIP_TYPOGRAPHY.headline, KIP_TABULAR_NUMS, { color: colors.text }]}>
              {elevationDisplay}
            </Text>
          </View>
          <View style={[styles.metricDivider, { backgroundColor: colors.border }]} />
          <View style={styles.metricCol}>
            <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.textTertiary }]}>
              Moving
            </Text>
            <Text style={[KIP_TYPOGRAPHY.headline, KIP_TABULAR_NUMS, { color: colors.text }]}>
              {formatDuration(movingMs)}
            </Text>
          </View>
        </View>

        {gpsNote ? (
          <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.accent, marginTop: KIP_SPACING.md }]}>
            {gpsNote}
          </Text>
        ) : null}
      </View>

      {/* Clean bottom controls */}
      <View style={styles.controlsRow}>
        {isIdle ? (
          <TactileButton
            label="Start Trip"
            variant="primary"
            size="lg"
            fullWidth
            icon={<PlayIcon size={16} color={colors.onPrimary} />}
            onPress={() => void startAutoSession()}
          />
        ) : (
          <>
            <TactileButton
              label={isRecording ? 'Pause' : 'Resume'}
              variant="secondary"
              size="lg"
              icon={
                isRecording ? (
                  <PauseIcon size={15} color={colors.text} />
                ) : (
                  <PlayIcon size={15} color={colors.text} />
                )
              }
              onPress={handleTogglePause}
              style={{ flex: 1 }}
            />
            <TactileButton
              label={saving ? 'Saving…' : 'Save & Stop'}
              variant="primary"
              size="lg"
              loading={saving}
              icon={<StopIcon size={14} color={colors.onPrimary} />}
              onPress={() => void handleSaveAndReset()}
              style={{ flex: 1.2 }}
            />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: KIP_SPACING.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: KIP_SPACING.md,
  },
  logsChip: {
    paddingHorizontal: KIP_SPACING.md,
    paddingVertical: 8,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
  },
  heroCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerText: {
    fontSize: 56,
    fontWeight: '700',
    letterSpacing: -1.5,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginTop: KIP_SPACING.xl,
    paddingVertical: KIP_SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  metricCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: KIP_SPACING.sm,
    paddingBottom: KIP_SPACING.md,
  },
});
