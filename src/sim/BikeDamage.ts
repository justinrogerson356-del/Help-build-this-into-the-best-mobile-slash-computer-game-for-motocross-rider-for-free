export interface DamageState {
  overallHealth: number; // 0..1 (1 = 100% healthy)
  forkHealth: number;
  engineHealth: number;
  frameHealth: number;
  crashCount: number;
  bottomOutCount: number;
}

export class BikeDamage {
  public forkHealth = 1.0;
  public engineHealth = 1.0;
  public frameHealth = 1.0;
  public crashCount = 0;
  public bottomOutCount = 0;

  public reset(): void {
    this.forkHealth = 1.0;
    this.engineHealth = 1.0;
    this.frameHealth = 1.0;
    this.crashCount = 0;
    this.bottomOutCount = 0;
  }

  public applyCrashImpact(impactSeverity: number): void {
    const sev = Math.max(0.05, Math.min(1, impactSeverity));
    this.crashCount += 1;
    this.frameHealth = Math.max(0.25, this.frameHealth - sev * 0.14);
    this.forkHealth = Math.max(0.25, this.forkHealth - sev * 0.16);
    this.engineHealth = Math.max(0.35, this.engineHealth - sev * 0.1);
  }

  public applyBottomOut(forceExcess: number): void {
    this.bottomOutCount += 1;
    const dmg = Math.min(0.04, forceExcess * 0.004);
    this.forkHealth = Math.max(0.35, this.forkHealth - dmg);
  }

  public getState(): DamageState {
    const overallHealth = (this.forkHealth + this.engineHealth + this.frameHealth) / 3;
    return {
      overallHealth,
      forkHealth: this.forkHealth,
      engineHealth: this.engineHealth,
      frameHealth: this.frameHealth,
      crashCount: this.crashCount,
      bottomOutCount: this.bottomOutCount,
    };
  }
}
