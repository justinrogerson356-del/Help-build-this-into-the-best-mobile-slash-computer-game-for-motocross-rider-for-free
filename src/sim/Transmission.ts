import type { EngineClassSpec } from './catalog';

export class Transmission {
  public gear = 1; // 0 = Neutral, 1..N
  public clutchSlip = 1.0; // 1 = engaged, 0 = disengaged

  constructor(
    private spec: EngineClassSpec,
    public sprocketRatio = 1.0,
  ) {}

  public setSpec(spec: EngineClassSpec, sprocketRatio = 1.0): void {
    this.spec = spec;
    this.sprocketRatio = sprocketRatio;
    this.gear = Math.min(this.gear, spec.gearRatios.length);
  }

  public shiftUp(): void {
    if (this.gear < this.spec.gearRatios.length) {
      this.gear += 1;
    }
  }

  public shiftDown(): void {
    if (this.gear > 0) {
      this.gear -= 1;
    }
  }

  public getCurrentRatio(): number {
    if (this.gear <= 0) return 0;
    const gRatio = this.spec.gearRatios[this.gear - 1] ?? 1.0;
    const finalDriveBase = 4.6;
    return gRatio * this.spec.primaryDriveRatio * finalDriveBase * this.sprocketRatio;
  }

  public computeWheelDrivenEngineRpm(wheelLinearSpeedMs: number): number {
    const ratio = this.getCurrentRatio();
    if (ratio <= 0) return this.spec.idleRpm;
    const wheelCircumference = 2 * Math.PI * this.spec.wheelRadiusM;
    const wheelRpm = (Math.max(0, wheelLinearSpeedMs) / wheelCircumference) * 60;
    return wheelRpm * ratio;
  }

  public computeRearWheelTorque(engineTorqueNm: number, clutchInput: number): number {
    if (this.gear <= 0) {
      this.clutchSlip = 0;
      return 0;
    }
    this.clutchSlip = Math.max(0, Math.min(1, 1 - clutchInput));
    return engineTorqueNm * this.getCurrentRatio() * this.clutchSlip;
  }

  public autoShiftIfNeeded(engineRpm: number, speedMs: number): void {
    if (this.gear === 0 && speedMs > 0.5) {
      this.gear = 1;
      return;
    }
    if (this.gear > 0 && engineRpm > this.spec.redlineRpm * 0.89 && this.gear < this.spec.gearRatios.length) {
      this.gear += 1;
    } else if (this.gear > 1 && engineRpm < this.spec.peakTorqueRpm * 0.48) {
      this.gear -= 1;
    }
  }
}
