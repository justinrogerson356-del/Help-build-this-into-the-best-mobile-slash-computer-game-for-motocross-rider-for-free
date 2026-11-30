import type { GameModeId } from './catalog';

export interface LapResult {
  lapNumber: number;
  lapTimeMs: number;
}

export interface RaceSnapshot {
  countdownSeconds: number;
  gateDropped: boolean;
  currentLap: number;
  totalLaps: number;
  currentLapMs: number;
  bestLapMs: number | null;
  lastLapMs: number | null;
  lapTimes: number[];
  position: number;
  totalRacers: number;
  finished: boolean;
  totalRaceMs: number;
  sectorIndex: number; // 0, 1, 2
}

export class LapManager {
  public countdownSeconds = 3.0;
  public gateDropped = false;
  public currentLap = 1;
  public currentLapMs = 0;
  public totalRaceMs = 0;
  public bestLapMs: number | null = null;
  public lastLapMs: number | null = null;
  public lapTimes: number[] = [];
  public finished = false;
  public sectorIndex = 0;

  private lastSNorm = 0;
  private maxSectorReached = 0;

  constructor(
    public totalLaps = 3,
    public mode: GameModeId = 'championship',
  ) {
    this.reset(totalLaps, mode);
  }

  public reset(totalLaps: number, mode: GameModeId): void {
    this.totalLaps = totalLaps;
    this.mode = mode;
    const instantDrop = mode === 'free_ride' || mode === 'practice';
    this.countdownSeconds = instantDrop ? 0 : 3.0;
    this.gateDropped = instantDrop;
    this.currentLap = 1;
    this.currentLapMs = 0;
    this.totalRaceMs = 0;
    this.bestLapMs = null;
    this.lastLapMs = null;
    this.lapTimes = [];
    this.finished = false;
    this.lastSNorm = 0;
    this.maxSectorReached = 0;
    this.sectorIndex = 0;
  }

  public step(dt: number, playerSNorm: number, racerProgressList: number[]): RaceSnapshot {
    if (!this.gateDropped) {
      this.countdownSeconds = Math.max(0, this.countdownSeconds - dt);
      if (this.countdownSeconds <= 0) {
        this.gateDropped = true;
      }
      return this.getSnapshot(1, racerProgressList.length + 1);
    }

    if (!this.finished) {
      const dtMs = dt * 1000;
      this.currentLapMs += dtMs;
      this.totalRaceMs += dtMs;

      // Sector progression: 0 (0..0.33), 1 (0.33..0.66), 2 (0.66..1.0)
      if (playerSNorm > 0.3 && playerSNorm < 0.6 && this.maxSectorReached === 0) {
        this.maxSectorReached = 1;
        this.sectorIndex = 1;
      } else if (playerSNorm > 0.62 && playerSNorm < 0.92 && this.maxSectorReached === 1) {
        this.maxSectorReached = 2;
        this.sectorIndex = 2;
      }

      // Detect finish line crossing after completing all sectors
      if (this.lastSNorm > 0.65 && playerSNorm < 0.25 && this.maxSectorReached >= 2) {
        const completedMs = Math.round(this.currentLapMs);
        this.lapTimes.push(completedMs);
        this.lastLapMs = completedMs;
        if (this.bestLapMs === null || completedMs < this.bestLapMs) {
          this.bestLapMs = completedMs;
        }
        this.currentLapMs = 0;
        this.maxSectorReached = 0;
        this.sectorIndex = 0;

        if (this.mode !== 'free_ride' && this.mode !== 'practice' && this.currentLap >= this.totalLaps) {
          this.finished = true;
        } else {
          this.currentLap += 1;
        }
      }

      this.lastSNorm = playerSNorm;
    }

    const playerProgress = (this.currentLap - 1) + playerSNorm;
    let rank = 1;
    for (const aiProg of racerProgressList) {
      if (aiProg > playerProgress) rank += 1;
    }

    return this.getSnapshot(rank, racerProgressList.length + 1);
  }

  public getSnapshot(position = 1, totalRacers = 6): RaceSnapshot {
    return {
      countdownSeconds: this.countdownSeconds,
      gateDropped: this.gateDropped,
      currentLap: this.currentLap,
      totalLaps: this.totalLaps,
      currentLapMs: Math.round(this.currentLapMs),
      bestLapMs: this.bestLapMs,
      lastLapMs: this.lastLapMs,
      lapTimes: [...this.lapTimes],
      position,
      totalRacers,
      finished: this.finished,
      totalRaceMs: Math.round(this.totalRaceMs),
      sectorIndex: this.sectorIndex,
    };
  }
}

export function formatLapTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '--:--.--';
  const totalSec = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((totalSec * 100) % 100);
  return `${mins}:${secs.toString().padStart(2, '0')}.${hundredths.toString().padStart(2, '0')}`;
}
