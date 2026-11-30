export interface SuspensionParams {
  maxTravelM: number;
  baseSpringK: number;
  baseDamperC: number;
  springRateMult: number;
  compressionMult: number;
  reboundMult: number;
}

export interface SuspensionState {
  compressionM: number;
  compressionNorm: number; // 0..1
  velocityMs: number;
  forceN: number;
  bottomedOut: boolean;
}

export class Suspension {
  public compressionM = 0;
  public prevCompressionM = 0;
  public velocityMs = 0;
  public bottomedOut = false;

  constructor(private params: SuspensionParams) {}

  public updateTuning(
    springRateMult: number,
    compressionMult: number,
    reboundMult: number,
  ): void {
    this.params.springRateMult = springRateMult;
    this.params.compressionMult = compressionMult;
    this.params.reboundMult = reboundMult;
  }

  public step(dt: number, targetCompressionM: number): SuspensionState {
    const clampedTarget = Math.max(0, Math.min(this.params.maxTravelM, targetCompressionM));
    this.prevCompressionM = this.compressionM;
    this.compressionM = clampedTarget;

    const rawVel = dt > 0.0001 ? (this.compressionM - this.prevCompressionM) / dt : 0;
    this.velocityMs = Math.max(-12, Math.min(12, rawVel));

    const k = this.params.baseSpringK * this.params.springRateMult;
    const damperMult = this.velocityMs >= 0 ? this.params.compressionMult : this.params.reboundMult;
    const c = this.params.baseDamperC * damperMult;

    let forceN = this.compressionM * k + this.velocityMs * c;
    this.bottomedOut = this.compressionM >= this.params.maxTravelM * 0.96;

    if (this.bottomedOut) {
      forceN *= 1.45; // Progressive hydraulic bottoming cone resistance
    }

    return {
      compressionM: this.compressionM,
      compressionNorm: this.compressionM / this.params.maxTravelM,
      velocityMs: this.velocityMs,
      forceN: Math.max(0, forceN),
      bottomedOut: this.bottomedOut,
    };
  }
}
