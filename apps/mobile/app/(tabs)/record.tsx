import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { ActivityRecord, ActivityType } from '@kip/shared-types';
import { useKipTheme } from '../../src/theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../../src/theme/tokens';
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
import { KipMascot } from '../../src/components/KipMascot';
import {
  GpsIcon,
  PauseIcon,
  PlayIcon,
  StopIcon,
} from '../../src/components/KipIcons';
import { KipBadge, KipCard } from '../../src/components/KipUI';
import { notifyActivitySaved } from '../../src/services/notifications';

const TYPES: ActivityType[] = ['walking', 'running', 'cycling', 'hiking', 'outdoor'];

export default function RecordScreen() {
  const { colors } = useKipTheme();
  const [selectedType, setSelectedType] = useState<ActivityType>('walking');
  const [elapsedMs, setElapsedMs] = useState(0);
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
        setLiveDistanceM(m.distanceMeters);
        setLiveAvgSpeedMps(m.averageSpeedMps);
        setLiveElevationGain(m.elevationGainMeters);
      } else {
        setElapsedMs(Date.now() - activeActivity.startedAt);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [activeActivity]);

  const handleStart = async () => {
    setErrorMsg(null);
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
          onAcceptedSample: async () => {
            // Incremental GPS sample captured by isolated background task
          },
        },
      });
      setActiveActivity(record);
      setElapsedMs(0);
      setLiveDistanceM(0);
      setLiveAvgSpeedMps(0);
      setLiveElevationGain(null);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start GPS tracking.');
    }
  };

  const handleTogglePause = () => {
    if (!activeActivity) return;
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
      movingDurationMs: metrics?.movingDurationMs ?? elapsedMs,
      averageSpeedMps: metrics?.averageSpeedMps ?? liveAvgSpeedMps,
      maxSpeedMps: metrics?.maxSpeedMps ?? liveAvgSpeedMps,
      elevationGainMeters: metrics?.elevationGainMeters ?? liveElevationGain,
      elevationLossMeters: metrics?.elevationLossMeters ?? null,
      updatedAt: now,
    };

    saveCompletedActivity(completed);
    setElapsedMs(0);
    setLiveDistanceM(0);
    setLiveAvgSpeedMps(0);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    void notifyActivitySaved(completed.title, formatDistance(completed.distanceMeters, units));
  };

  const isRecording = activeActivity?.status === 'recording';
  const isPaused = activeActivity?.status === 'paused';
  const speedKmh = (liveAvgSpeedMps * 3.6).toFixed(1);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      {/* Companion & GPS Signal Header */}
      <KipCard elevated>
        <View style={styles.headerRow}>
          <KipMascot state={isRecording ? 'walking' : 'idle'} size={58} />
          <View style={{ flex: 1 }}>
            <Text style={[KIP_TYPOGRAPHY.h2, { color: colors.text }]}>
              {isRecording
                ? 'Recording Offline'
                : isPaused
                  ? 'Paused'
                  : 'Ready to Record'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
              <KipBadge
                label={
                  gpsAccuracyMeters !== null
                    ? `GPS ±${Math.round(gpsAccuracyMeters)}m`
                    : 'GPS Standby'
                }
                tone={gpsAccuracyMeters !== null && gpsAccuracyMeters <= 25 ? 'secondary' : 'accent'}
                icon={<GpsIcon size={13} color={colors.secondary} />}
              />
              {isRecording ? <KipBadge label="LIVE" tone="danger" /> : null}
            </View>
          </View>
        </View>
      </KipCard>

      {/* Activity Type Selector */}
      {!activeActivity ? (
        <View style={styles.typeRow}>
          {TYPES.map((t) => {
            const active = selectedType === t;
            return (
              <Pressable
                key={t}
                onPress={() => {
                  setSelectedType(t);
                  void Haptics.selectionAsync();
                }}
                style={[
                  styles.typeChip,
                  {
                    backgroundColor: active ? colors.secondary : colors.surface,
                    borderColor: active ? colors.secondary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    KIP_TYPOGRAPHY.caption,
                    { color: active ? colors.textInverse : colors.text, fontWeight: '700' },
                  ]}
                >
                  {ACTIVITY_TYPE_LABELS[t]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Hero Telemetry Cockpit */}
      <KipCard style={{ paddingVertical: 24 }}>
        <View style={styles.heroMetrics}>
          <View style={styles.heroCell}>
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted, letterSpacing: 1 }]}>
              DURATION
            </Text>
            <Text style={[styles.heroNumber, { color: colors.text }]}>
              {formatDuration(elapsedMs)}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.heroCell}>
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted, letterSpacing: 1 }]}>
              DISTANCE
            </Text>
            <Text style={[styles.heroNumber, { color: colors.secondary }]}>
              {formatDistance(liveDistanceM, units)}
            </Text>
          </View>
        </View>

        <View style={[styles.subMetrics, { borderTopColor: colors.border }]}>
          <View style={styles.subCell}>
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>AVG SPEED</Text>
            <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text, marginTop: 2 }]}>
              {speedKmh} km/h
            </Text>
          </View>
          <View style={styles.subCell}>
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>ELEV GAIN</Text>
            <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text, marginTop: 2 }]}>
              {liveElevationGain !== null ? `+${Math.round(liveElevationGain)} m` : '—'}
            </Text>
          </View>
          <View style={styles.subCell}>
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>PRIVACY</Text>
            <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.accent, marginTop: 2 }]}>
              {defaultVisibility}
            </Text>
          </View>
        </View>
      </KipCard>

      {errorMsg ? (
        <KipCard style={{ borderColor: colors.danger }}>
          <Text style={[KIP_TYPOGRAPHY.body, { color: colors.danger }]}>{errorMsg}</Text>
        </KipCard>
      ) : null}

      {/* Tactile Controls */}
      {!activeActivity ? (
        <Pressable
          onPress={handleStart}
          style={[styles.startButton, { backgroundColor: colors.secondary }]}
        >
          <PlayIcon size={20} color={colors.textInverse} />
          <Text style={{ color: colors.textInverse, fontWeight: '800', fontSize: 17 }}>
            Start {ACTIVITY_TYPE_LABELS[selectedType]}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.controlsRow}>
          <Pressable
            onPress={handleTogglePause}
            style={[
              styles.controlBtn,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
            ]}
          >
            {isRecording ? (
              <PauseIcon size={18} color={colors.text} />
            ) : (
              <PlayIcon size={18} color={colors.secondary} />
            )}
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>
              {isRecording ? 'Pause' : 'Resume'}
            </Text>
          </Pressable>
          <Pressable
            onPress={handleFinish}
            style={[
              styles.controlBtn,
              { backgroundColor: colors.accent, borderColor: colors.accent },
            ]}
          >
            <StopIcon size={16} color={colors.textInverse} />
            <Text style={{ color: colors.textInverse, fontWeight: '800', fontSize: 15 }}>
              Finish & Save
            </Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: KIP_SPACING.lg, gap: KIP_SPACING.md, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: KIP_SPACING.md },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: KIP_SPACING.sm },
  typeChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
  },
  heroMetrics: { flexDirection: 'row', alignItems: 'center' },
  heroCell: { flex: 1, alignItems: 'center', gap: 6 },
  heroNumber: {
    fontSize: 34,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  divider: { width: 1, height: 54 },
  subMetrics: {
    flexDirection: 'row',
    marginTop: 22,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  subCell: { flex: 1, alignItems: 'center' },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 18,
    borderRadius: KIP_RADII.lg,
  },
  controlsRow: { flexDirection: 'row', gap: KIP_SPACING.md },
  controlBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: KIP_RADII.lg,
    borderWidth: 1,
  },
});
