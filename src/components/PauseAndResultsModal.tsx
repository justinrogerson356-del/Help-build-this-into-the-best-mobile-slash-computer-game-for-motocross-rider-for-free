import { Flag, Play, RotateCcw, Trophy, Wrench } from 'lucide-react';
import { formatLapTime, type RaceSnapshot } from '../sim/LapManager';
import type { BikeTelemetrySnapshot } from '../sim/BikeController';
import { getTrack, type GameModeId } from '../sim/catalog';

interface PauseAndResultsModalProps {
  mode: 'paused' | 'gameover';
  trackId: string;
  gameMode: GameModeId;
  race: RaceSnapshot | null;
  telemetry: BikeTelemetrySnapshot | null;
  pointsAwarded: number;
  onResume: () => void;
  onRestartGate: () => void;
  onOpenGarage: () => void;
  onOpenTracks: () => void;
  onReturnTitle: () => void;
}

export function PauseAndResultsModal({
  mode,
  trackId,
  gameMode,
  race,
  telemetry,
  pointsAwarded,
  onResume,
  onRestartGate,
  onOpenGarage,
  onOpenTracks,
  onReturnTitle,
}: PauseAndResultsModalProps) {
  const track = getTrack(trackId);
  const isResults = mode === 'gameover';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#07090C]/75">
      <div className="w-full max-w-md bg-[#0D1117] border border-white/15 rounded-xl shadow-2xl p-6 space-y-5">
        <div className="flex items-center gap-3">
          {isResults ? (
            <Trophy className="w-7 h-7 text-orange-400 shrink-0" />
          ) : (
            <Flag className="w-6 h-6 text-orange-400 shrink-0" />
          )}
          <div>
            <div className="text-[11px] font-mono-tabular uppercase tracking-widest text-orange-400">
              {track.name} · {gameMode.replace('_', ' ')}
            </div>
            <h2 className="font-display text-2xl font-bold uppercase text-white">
              {isResults ? `Checkered Flag · P${race?.position ?? 1}` : 'Moto Paused'}
            </h2>
          </div>
        </div>

        {isResults && race && (
          <div className="grid grid-cols-2 gap-2.5 text-xs font-mono-tabular">
            <div className="rounded-lg bg-[#141A24] border border-white/10 p-3">
              <div className="text-slate-400 text-[10px]">TOTAL RACE TIME</div>
              <div className="text-base font-bold text-white mt-0.5">{formatLapTime(race.totalRaceMs)}</div>
            </div>
            <div className="rounded-lg bg-[#141A24] border border-white/10 p-3">
              <div className="text-slate-400 text-[10px]">BEST LAP</div>
              <div className="text-base font-bold text-emerald-400 mt-0.5">{formatLapTime(race.bestLapMs)}</div>
            </div>
            <div className="rounded-lg bg-[#141A24] border border-white/10 p-3">
              <div className="text-slate-400 text-[10px]">TOP SPEED</div>
              <div className="text-base font-bold text-slate-100 mt-0.5">
                {Math.round(telemetry?.topSpeedKmh ?? 0)} KM/H
              </div>
            </div>
            <div className="rounded-lg bg-[#141A24] border border-white/10 p-3">
              <div className="text-slate-400 text-[10px]">CAREER POINTS</div>
              <div className="text-base font-bold text-orange-400 mt-0.5">+{pointsAwarded} PTS</div>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {!isResults ? (
            <button
              type="button"
              onClick={onResume}
              className="flex items-center justify-center gap-2 w-full py-3 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold uppercase tracking-wider text-sm transition cursor-pointer"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              <span>Resume Moto</span>
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestartGate}
              className="flex items-center justify-center gap-2 w-full py-3 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold uppercase tracking-wider text-sm transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Race Again</span>
            </button>
          )}

          {!isResults && (
            <button
              type="button"
              onClick={onRestartGate}
              className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-slate-100 font-semibold text-xs transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-orange-400" />
              <span>Restart Starting Gate</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenGarage}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 font-semibold text-xs transition cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5 text-orange-400" />
              <span>Garage</span>
            </button>
            <button
              type="button"
              onClick={onOpenTracks}
              className="py-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 font-semibold text-xs transition cursor-pointer"
            >
              Tracks &amp; Weather
            </button>
          </div>

          <button
            type="button"
            onClick={onReturnTitle}
            className="py-2 rounded-lg text-slate-400 hover:text-slate-200 text-xs font-medium transition cursor-pointer"
          >
            Return to Title Screen
          </button>
        </div>
      </div>
    </div>
  );
}
