import type { EngineClassSpec } from './catalog';

export interface EngineState {
  rpm: number;
  torqueNm: number;
  powerFactor: number;
  onRevLimiter: boolean;
}

/**
 * Evaluates realistic 2-stroke vs 4-stroke torque curves normalized around peakTorqueRpm & peakPowerRpm.
 * Two-strokes exhibit a sharp mid-to-top powerband surge; four-strokes deliver broad low-end tractor torque.
 */
export function evaluateTorqueCurve(
  spec: EngineClassSpec,
  rpm: number,
): number {
  const clampedRpm = Math.max(spec.idleRpm, Math.min(spec.redlineRpm, rpm));
  const normPeak = clampedRpm / spec.peakTorqueRpm;

  let curve = 0;
  if (spec.stroke === '2T') {
    // Below powerband: softer low-end, then steep hit around 0.78..1.05 peakTorqueRpm
    if (normPeak < 0.72) {
      curve = 0.28 + 0.32 * (normPeak / 0.72);
    } else if (normPeak <= 1.05) {
      const t = (normPeak - 0.72) / 0.33;
      curve = 0.6 + 0.4 * Math.sin((t * Math.PI) / 2);
    } else {
      const over = (clampedRpm - spec.peakTorqueRpm * 1.05) / Math.max(400, spec.redlineRpm - spec.peakTorqueRpm * 1.05);
      curve = Math.max(0.25, 1.0 - 0.72 * Math.pow(Math.max(0, over), 1.35));
    }
  } else {
    // 4-stroke: strong off-idle grunt and broad plateau
    if (normPeak < 0.85) {
      curve = 0.62 + 0.38 * Math.sin(((normPeak / 0.85) * Math.PI) / 2);
    } else if (normPeak <= 1.12) {
      curve = 1.0;
    } else {
      const over = (clampedRpm - spec.peakTorqueRpm * 1.12) / Math.max(500, spec.redlineRpm - spec.peakTorqueRpm * 1.12);
      curve = Math.max(0.35, 1.0 - 0.58 * Math.pow(Math.max(0, over), 1.4));
    }
  }

  return spec.maxTorqueNm * Math.max(0.15, Math.min(1.0, curve));
}

export class BikeEngine {
  public rpm: number;
  public torqueNm = 0;
  public onRevLimiter = false;

  constructor(private spec: EngineClassSpec) {
    this.rpm = spec.idleRpm;
  }

  public setSpec(spec: EngineClassSpec): void {
    this.spec = spec;
    this.rpm = Math.max(spec.idleRpm, Math.min(spec.redlineRpm, this.rpm));
  }

  public step(
    dt: number,
    throttle: number,
    wheelDrivenRpm: number,
    clutchEngagement: number,
    engineHealth: number, // 0..1
  ): EngineState {
    const clampedThrottle = Math.max(0, Math.min(1, throttle));
    const healthMult = 0.55 + 0.45 * Math.max(0, Math.min(1, engineHealth));

    const curveTorque = evaluateTorqueCurve(this.spec, this.rpm) * healthMult;
    const driveTorque = curveTorque * clampedThrottle;
    const brakingTorque =
      clampedThrottle < 0.08
        ? this.spec.maxTorqueNm * this.spec.engineBrakingFactor * (this.rpm / this.spec.redlineRpm)
        : 0;

    // Free-rev acceleration vs coupled drivetrain pull
    const freeTargetRpm =
      this.spec.idleRpm + (this.spec.redlineRpm - this.spec.idleRpm) * Math.pow(clampedThrottle, 0.78);

    const freeAccelRate = (freeTargetRpm - this.rpm) / Math.max(0.08, this.spec.flywheelInertia);
    const launchSlipMinRpm = this.spec.idleRpm + clampedThrottle * (this.spec.peakTorqueRpm * 0.55 - this.spec.idleRpm);
    const coupledTargetRpm = Math.max(launchSlipMinRpm, wheelDrivenRpm);
    const couplePull = (coupledTargetRpm - this.rpm) * clutchEngagement * 8.5;

    const freeShare = 1 - clutchEngagement * 0.55;
    this.rpm += (freeAccelRate * freeShare + couplePull) * dt;

    // Rev limiter bounce
    if (this.rpm >= this.spec.redlineRpm) {
      this.rpm = this.spec.redlineRpm - 180;
      this.onRevLimiter = true;
    } else {
      this.onRevLimiter = false;
    }

    if (this.rpm < this.spec.idleRpm) {
      this.rpm = this.spec.idleRpm;
    }

    this.torqueNm = driveTorque - brakingTorque;
    const powerFactor = Math.max(0, Math.min(1, (this.rpm - this.spec.idleRpm) / (this.spec.redlineRpm - this.spec.idleRpm)));

    return {
      rpm: this.rpm,
      torqueNm: this.torqueNm,
      powerFactor,
      onRevLimiter: this.onRevLimiter,
    };
  }
}
