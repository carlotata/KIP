import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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

const TYPES: ActivityType[] = ['walking', 'running', 'cycling', 'hiking', 'outdoor'];

export default function RecordScreen() {
  const { colors } = useKipTheme();
  const [selectedType, setSelectedType] = useState<ActivityType>('walking');
  const [elapsedMs, setElapsedMs] = useState(0);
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
            // Persisted incrementally into SQLite activity_points on native device runtime
          },
        },
      });
      setActiveActivity(record);
      setElapsedMs(0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start GPS tracking.');
    }
  };

  const handleTogglePause = () => {
    if (!activeActivity) return;
    const processor = getActiveTrackProcessor();
    const now = Date.now();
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
      distanceMeters: metrics?.distanceMeters ?? activeActivity.distanceMeters,
      elapsedDurationMs: metrics?.elapsedDurationMs ?? elapsedMs,
      movingDurationMs: metrics?.movingDurationMs ?? elapsedMs,
      averageSpeedMps: metrics?.averageSpeedMps ?? 0,
      maxSpeedMps: metrics?.maxSpeedMps ?? 0,
      elevationGainMeters: metrics?.elevationGainMeters ?? null,
      elevationLossMeters: metrics?.elevationLossMeters ?? null,
      updatedAt: now,
    };

    saveCompletedActivity(completed);
    setElapsedMs(0);
  };

  const isRecording = activeActivity?.status === 'recording';
  const isPaused = activeActivity?.status === 'paused';

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.headerRow}>
        <KipMascot state={isRecording ? 'walking' : 'idle'} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={[KIP_TYPOGRAPHY.h2, { color: colors.text }]}>
            {isRecording ? 'Recording Active' : isPaused ? 'Recording Paused' : 'Ready to Track'}
          </Text>
          <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>
            GPS Quality:{' '}
            {gpsAccuracyMeters !== null ? `±${Math.round(gpsAccuracyMeters)}m` : 'Acquiring signal'}
          </Text>
        </View>
      </View>

      {!activeActivity ? (
        <View style={styles.typeRow}>
          {TYPES.map((t) => {
            const active = selectedType === t;
            return (
              <Pressable
                key={t}
                onPress={() => setSelectedType(t)}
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
                    { color: active ? colors.textInverse : colors.text },
                  ]}
                >
                  {ACTIVITY_TYPE_LABELS[t]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={[styles.metricsGrid, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.metricCell}>
          <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>DURATION</Text>
          <Text style={[KIP_TYPOGRAPHY.metric, { color: colors.text }]}>
            {formatDuration(elapsedMs)}
          </Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted }]}>DISTANCE</Text>
          <Text style={[KIP_TYPOGRAPHY.metric, { color: colors.secondary }]}>
            {formatDistance(activeActivity?.distanceMeters ?? 0, units)}
          </Text>
        </View>
      </View>

      {errorMsg ? (
        <Text style={[KIP_TYPOGRAPHY.body, { color: colors.danger }]}>{errorMsg}</Text>
      ) : null}

      {!activeActivity ? (
        <Pressable
          onPress={handleStart}
          style={[styles.primaryBtn, { backgroundColor: colors.secondary }]}
        >
          <Text style={{ color: colors.textInverse, fontWeight: '700', fontSize: 16 }}>
            Start {ACTIVITY_TYPE_LABELS[selectedType]}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.controlsRow}>
          <Pressable
            onPress={handleTogglePause}
            style={[styles.controlBtn, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
          >
            <Text style={{ color: colors.text, fontWeight: '700' }}>
              {isRecording ? 'Pause' : 'Resume'}
            </Text>
          </Pressable>
          <Pressable
            onPress={handleFinish}
            style={[styles.controlBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}
          >
            <Text style={{ color: colors.textInverse, fontWeight: '700' }}>Finish & Save</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: KIP_SPACING.lg, gap: KIP_SPACING.lg },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: KIP_SPACING.md },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: KIP_SPACING.sm },
  typeChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: KIP_RADII.pill,
    borderWidth: 1,
  },
  metricsGrid: {
    flexDirection: 'row',
    borderRadius: KIP_RADII.lg,
    borderWidth: 1,
    padding: KIP_SPACING.lg,
  },
  metricCell: { flex: 1, alignItems: 'center', gap: 4 },
  primaryBtn: {
    paddingVertical: 16,
    borderRadius: KIP_RADII.md,
    alignItems: 'center',
  },
  controlsRow: { flexDirection: 'row', gap: KIP_SPACING.md },
  controlBtn: {
    flex: 1,
    paddingVertical: 15,
    borderRadius: KIP_RADII.md,
    borderWidth: 1,
    alignItems: 'center',
  },
});
