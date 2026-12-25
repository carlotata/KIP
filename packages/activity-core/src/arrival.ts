import type {
  ArrivalConfig,
  ArrivalState,
  Coordinates,
  GpsSample,
} from '@kip/shared-types';
import { haversineDistanceMeters } from './geo.js';

export const DEFAULT_ARRIVAL_CONFIG: ArrivalConfig = {
  enterRadiusMeters: 25,
  exitRadiusMeters: 50,
  maxAccuracyMeters: 30,
  minConsecutiveFixes: 3,
  minDwellMs: 5_000,
  maxDriftSpeedMps: 20,
};

/**
 * Reliable destination arrival detector.
 * Never triggers on a single noisy GPS fix: enforces accuracy gating, drift rejection,
 * consecutive fix confirmation, dwell-time, and hysteresis exit radius.
 */
export class ArrivalDetector {
  private readonly destination: Coordinates;
  private readonly config: ArrivalConfig;
  private state: ArrivalState;
  private lastValidSample: GpsSample | null = null;

  constructor(destination: Coordinates, config: Partial<ArrivalConfig> = {}) {
    const merged: ArrivalConfig = { ...DEFAULT_ARRIVAL_CONFIG, ...config };
    if (merged.exitRadiusMeters <= merged.enterRadiusMeters) {
      throw new Error('ArrivalDetector requires exitRadiusMeters > enterRadiusMeters');
    }
    this.destination = destination;
    this.config = merged;
    this.state = {
      phase: 'far',
      distanceToDestinationMeters: Infinity,
      consecutiveValidFixes: 0,
      firstEnteredAt: null,
      arrivedAt: null,
      lastFixAccuracyMeters: null,
      rejectionReason: null,
    };
  }

  public evaluate(sample: GpsSample): { state: ArrivalState; justArrived: boolean } {
    const dist = haversineDistanceMeters(sample, this.destination);
    this.state.distanceToDestinationMeters = dist;
    this.state.lastFixAccuracyMeters = sample.accuracy;

    // 1. Accuracy gate
    if (sample.accuracy > this.config.maxAccuracyMeters) {
      this.state.rejectionReason = `GPS accuracy (${Math.round(sample.accuracy)}m) exceeds ${this.config.maxAccuracyMeters}m limit`;
      return { state: { ...this.state }, justArrived: false };
    }

    // 2. GPS drift / jump gate
    if (this.lastValidSample && sample.timestamp > this.lastValidSample.timestamp) {
      const dtSec = (sample.timestamp - this.lastValidSample.timestamp) / 1000;
      const jumpMeters = haversineDistanceMeters(this.lastValidSample, sample);
      if (dtSec > 0 && jumpMeters / dtSec > this.config.maxDriftSpeedMps) {
        this.state.rejectionReason = 'GPS drift/jump detected; ignoring fix for arrival';
        return { state: { ...this.state }, justArrived: false };
      }
    }

    this.lastValidSample = sample;
    this.state.rejectionReason = null;

    // 3. Hysteresis when already arrived — prevent repeated arrival notifications
    if (this.state.phase === 'arrived') {
      if (dist > this.config.exitRadiusMeters) {
        // User genuinely left the hysteresis band
        this.state.phase = dist <= this.config.exitRadiusMeters * 2 ? 'approaching' : 'far';
        this.state.consecutiveValidFixes = 0;
        this.state.firstEnteredAt = null;
        this.state.arrivedAt = null;
      }
      return { state: { ...this.state }, justArrived: false };
    }

    // 4. Inside arrival radius
    if (dist <= this.config.enterRadiusMeters) {
      this.state.consecutiveValidFixes += 1;
      if (this.state.firstEnteredAt === null) {
        this.state.firstEnteredAt = sample.timestamp;
      }

      const dwellMs = sample.timestamp - this.state.firstEnteredAt;
      const hasEnoughFixes =
        this.state.consecutiveValidFixes >= this.config.minConsecutiveFixes;
      const hasEnoughDwell = dwellMs >= this.config.minDwellMs;

      if (hasEnoughFixes && hasEnoughDwell) {
        this.state.phase = 'arrived';
        this.state.arrivedAt = sample.timestamp;
        return { state: { ...this.state }, justArrived: true };
      }

      this.state.phase = 'confirming';
      return { state: { ...this.state }, justArrived: false };
    }

    // 5. Outside enter radius: reset confirmation state
    this.state.consecutiveValidFixes = 0;
    this.state.firstEnteredAt = null;
    this.state.phase = dist <= this.config.exitRadiusMeters * 3 ? 'approaching' : 'far';
    return { state: { ...this.state }, justArrived: false };
  }

  public getState(): ArrivalState {
    return { ...this.state };
  }
}
