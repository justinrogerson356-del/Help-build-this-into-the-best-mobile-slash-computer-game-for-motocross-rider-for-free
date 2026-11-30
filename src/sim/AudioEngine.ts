import type { EngineClassSpec } from './catalog';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private initialized = false;

  public muted = false;
  public volume = 0.65;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.25;
      this.masterGain.connect(this.ctx.destination);

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 420;
      this.filter.Q.value = 3.2;

      this.oscPrimary = this.ctx.createOscillator();
      this.oscPrimary.type = 'sawtooth';
      this.oscPrimary.frequency.value = 65;

      this.oscSub = this.ctx.createOscillator();
      this.oscSub.type = 'triangle';
      this.oscSub.frequency.value = 32.5;

      this.oscPrimary.connect(this.filter);
      this.oscSub.connect(this.filter);
      this.filter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.oscPrimary.start();
      this.oscSub.start();
      this.initialized = true;
    } catch {
      // Ignore browser autoplay restrictions until user gesture
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume * 0.25, this.ctx.currentTime, 0.04);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.25, this.ctx.currentTime, 0.04);
    }
  }

  public updateEngine(
    rpm: number,
    throttle: number,
    spec: EngineClassSpec,
    active: boolean,
  ): void {
    if (!this.initialized || !this.ctx || !this.oscPrimary || !this.oscSub || !this.filter || !this.engineGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const rpmNorm = Math.max(0, Math.min(1.1, (rpm - spec.idleRpm) / (spec.redlineRpm - spec.idleRpm)));
    // 2T sounds sharper/higher pitched; 4T has lower sub pulse
    const freq = spec.basePitchHz * (0.65 + rpmNorm * (spec.stroke === '2T' ? 3.2 : 2.35));
    const subFreq = spec.stroke === '2T' ? freq * 0.99 : freq * 0.5;

    this.oscPrimary.type = spec.stroke === '2T' ? 'sawtooth' : 'square';
    this.oscPrimary.frequency.setTargetAtTime(freq, now, 0.03);
    this.oscSub.frequency.setTargetAtTime(subFreq, now, 0.03);

    const cutoff = (spec.stroke === '2T' ? 420 : 280) + rpmNorm * 1400 + throttle * 650;
    this.filter.frequency.setTargetAtTime(cutoff, now, 0.04);
    this.engineGain.gain.setTargetAtTime(0.22 + throttle * 0.35 + rpmNorm * 0.18, now, 0.04);
  }

  public playGateBeep(finalDrop: boolean): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(finalDrop ? 920 : 540, now);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (finalDrop ? 0.35 : 0.14));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (finalDrop ? 0.36 : 0.15));
  }

  public playSuspensionThud(intensity: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
    gain.gain.setValueAtTime(Math.min(0.6, 0.18 + intensity * 0.4), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public dispose(): void {
    try {
      this.oscPrimary?.stop();
      this.oscSub?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup error
    }
    this.initialized = false;
  }
}
