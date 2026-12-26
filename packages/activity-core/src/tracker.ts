import type {
  ActivitySummaryMetrics,
  ActivityType,
  GpsSample,
} from '@kip/shared-types';
import { haversineDistanceMeters } from './geo.js';

export interface GpsFilterConfig {
  maxHorizontalAccuracyMeters: number;
  minDisplacementMeters: number;
  minMovingSpeedMps: number;
  signalLossGapMs: number;
  elevationHysteresisMeters: number;
  maxVerticalAccuracyMeters: number;
}

export const DEFAULT_GPS_FILTER_CONFIG: GpsFilterConfig = {
  maxHorizontalAccuracyMeters: 45,
  minDisplacementMeters: 1.5,
  minMovingSpeedMps: 0.35,
  signalLossGapMs: 15_000,
  elevationHysteresisMeters: 3.0,
  maxVerticalAccuracyMeters: 25,
};

/**
 * Maximum plausible speed (m/s) per activity type for jump rejection.
 */
export const MAX_PLAUSIBLE_SPEED_MPS: Record<ActivityType, number> = {
  walking: 4.5, // ~16.2 km/h
  hiking: 5.5, // ~19.8 km/h
  running: 12.5, // ~45 km/h (elite sprint margin)
  cycling: 28.0, // ~100.8 km/h (steep descent margin)
  outdoor: 35.0, // ~126 km/h
};

export type SampleDecision =
  | { accepted: true; segmentDistanceMeters: number; instantaneousSpeedMps: number; resumedAfterSignalLoss: boolean }
  | { accepted: false; reason: 'paused' | 'invalid_coordinates' | 'poor_accuracy' | 'duplicate_timestamp' | 'below_jitter_threshold' | 'implausible_jump' };

export interface SerializedTrackState {
  activityType: ActivityType;
  startedAt: number;
  pausedAccumulatedMs: number;
  pausedAt: number | null;
  distanceMeters: number;
  movingDurationMs: number;
  maxSpeedMps: number;
  elevationGainMeters: number;
  elevationLossMeters: number;
  hasReliableElevation: boolean;
  lastAcceptedAltitude: number | null;
  lastAcceptedSample: GpsSample | null;
  acceptedPointsCount: number;
  rejectedPointsCount: number;
}

/**
 * Stateful, deterministic GPS track processor.
 * Designed for incremental ingestion and crash/restart recovery via snapshot/restore.
 */
export class GpsTrackProcessor {
  private state: SerializedTrackState;
  private readonly config: GpsFilterConfig;

  constructor(
    activityType: ActivityType,
    startedAt: number,
    config: Partial<GpsFilterConfig> = {},
    restoredState?: SerializedTrackState,
  ) {
    this.config = { ...DEFAULT_GPS_FILTER_CONFIG, ...config };
    this.state = restoredState
      ? { ...restoredState }
      : {
          activityType,
          startedAt,
          pausedAccumulatedMs: 0,
          pausedAt: null,
          distanceMeters: 0,
          movingDurationMs: 0,
          maxSpeedMps: 0,
          elevationGainMeters: 0,
          elevationLossMeters: 0,
          hasReliableElevation: false,
          lastAcceptedAltitude: null,
          lastAcceptedSample: null,
          acceptedPointsCount: 0,
          rejectedPointsCount: 0,
        };
  }

  public pause(timestamp: number): void {
    if (this.state.pausedAt === null) {
      this.state.pausedAt = timestamp;
    }
  }

  public resume(timestamp: number): void {
    if (this.state.pausedAt !== null) {
      this.state.pausedAccumulatedMs += Math.max(0, timestamp - this.state.pausedAt);
      this.state.pausedAt = null;
      // Clear last accepted sample link so distance across a pause is not counted
      this.state.lastAcceptedSample = null;
    }
  }

  public ingest(sample: GpsSample): SampleDecision {
    if (this.state.pausedAt !== null) {
      return { accepted: false, reason: 'paused' };
    }

    if (
      !Number.isFinite(sample.latitude) ||
      !Number.isFinite(sample.longitude) ||
      Math.abs(sample.latitude) > 90 ||
      Math.abs(sample.longitude) > 180
    ) {
      this.state.rejectedPointsCount += 1;
      return { accepted: false, reason: 'invalid_coordinates' };
    }

    if (sample.accuracy > this.config.maxHorizontalAccuracyMeters) {
      this.state.rejectedPointsCount += 1;
      return { accepted: false, reason: 'poor_accuracy' };
    }

    const prev = this.state.lastAcceptedSample;
    if (!prev) {
      this.acceptFirstOrResumedSample(sample);
      return {
        accepted: true,
        segmentDistanceMeters: 0,
        instantaneousSpeedMps: sample.speed ?? 0,
        resumedAfterSignalLoss: false,
      };
    }

    const dtMs = sample.timestamp - prev.timestamp;
    if (dtMs <= 0) {
      this.state.rejectedPointsCount += 1;
      return { accepted: false, reason: 'duplicate_timestamp' };
    }

    const distMeters = haversineDistanceMeters(prev, sample);
    const dtSec = dtMs / 1000;
    const computedSpeed = distMeters / dtSec;
    const maxPlausible = MAX_PLAUSIBLE_SPEED_MPS[this.state.activityType];

    // Implausible GPS jump check (e.g., tunnel exit / multipath teleport)
    if (computedSpeed > maxPlausible) {
      this.state.rejectedPointsCount += 1;
      return { accepted: false, reason: 'implausible_jump' };
    }

    // Filter stationary GPS jitter when displacement is below both threshold and half the reported accuracy
    const jitterFloor = Math.max(
      this.config.minDisplacementMeters,
      Math.min(sample.accuracy * 0.25, 5),
    );
    if (distMeters < jitterFloor) {
      this.state.rejectedPointsCount += 1;
      return { accepted: false, reason: 'below_jitter_threshold' };
    }

    const resumedAfterSignalLoss = dtMs > this.config.signalLossGapMs;

    this.state.distanceMeters += distMeters;
    if (!resumedAfterSignalLoss && computedSpeed >= this.config.minMovingSpeedMps) {
      this.state.movingDurationMs += dtMs;
    }

    const effectiveSpeed =
      sample.speed !== null && Number.isFinite(sample.speed) && sample.speed <= maxPlausible
        ? Math.max(computedSpeed, sample.speed)
        : computedSpeed;

    if (effectiveSpeed > this.state.maxSpeedMps && effectiveSpeed <= maxPlausible) {
      this.state.maxSpeedMps = effectiveSpeed;
    }

    this.updateElevation(sample);
    this.state.lastAcceptedSample = sample;
    this.state.acceptedPointsCount += 1;

    return {
      accepted: true,
      segmentDistanceMeters: distMeters,
      instantaneousSpeedMps: effectiveSpeed,
      resumedAfterSignalLoss,
    };
  }

  private acceptFirstOrResumedSample(sample: GpsSample): void {
    this.state.lastAcceptedSample = sample;
    this.state.acceptedPointsCount += 1;
    if (
      sample.altitude !== null &&
      Number.isFinite(sample.altitude) &&
      (sample.altitudeAccuracy === null ||
        sample.altitudeAccuracy <= this.config.maxVerticalAccuracyMeters)
    ) {
      this.state.hasReliableElevation = true;
      this.state.lastAcceptedAltitude = sample.altitude;
    }
  }

  private updateElevation(sample: GpsSample): void {
    if (
      sample.altitude === null ||
      !Number.isFinite(sample.altitude) ||
      (sample.altitudeAccuracy !== null &&
        sample.altitudeAccuracy > this.config.maxVerticalAccuracyMeters)
    ) {
      return;
    }

    this.state.hasReliableElevation = true;
    if (this.state.lastAcceptedAltitude === null) {
      this.state.lastAcceptedAltitude = sample.altitude;
      return;
    }

    const delta = sample.altitude - this.state.lastAcceptedAltitude;
    if (Math.abs(delta) >= this.config.elevationHysteresisMeters) {
      if (delta > 0) {
        this.state.elevationGainMeters += delta;
      } else {
        this.state.elevationLossMeters += Math.abs(delta);
      }
      this.state.lastAcceptedAltitude = sample.altitude;
    }
  }

  public getMetrics(nowTimestamp: number): ActivitySummaryMetrics {
    const activePauseMs =
      this.state.pausedAt !== null ? Math.max(0, nowTimestamp - this.state.pausedAt) : 0;
    const elapsedDurationMs = Math.max(
      0,
      nowTimestamp - this.state.startedAt - this.state.pausedAccumulatedMs - activePauseMs,
    );
    const movingSec = this.state.movingDurationMs / 1000;
    const elapsedSec = elapsedDurationMs / 1000;
    const denomSec = movingSec > 0 ? movingSec : elapsedSec;
    const averageSpeedMps = denomSec > 0 ? this.state.distanceMeters / denomSec : 0;

    return {
      distanceMeters: this.state.distanceMeters,
      elapsedDurationMs,
      movingDurationMs: this.state.movingDurationMs,
      averageSpeedMps,
      maxSpeedMps: this.state.maxSpeedMps,
      elevationGainMeters: this.state.hasReliableElevation
        ? this.state.elevationGainMeters
        : null,
      elevationLossMeters: this.state.hasReliableElevation
        ? this.state.elevationLossMeters
        : null,
      acceptedPointsCount: this.state.acceptedPointsCount,
      rejectedPointsCount: this.state.rejectedPointsCount,
    };
  }

  public serialize(): SerializedTrackState {
    return { ...this.state };
  }
}
