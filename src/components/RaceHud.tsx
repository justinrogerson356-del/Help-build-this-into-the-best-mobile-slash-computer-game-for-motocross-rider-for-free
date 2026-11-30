import { useEffect, useMemo, useState } from 'react';
import { Camera, Pause, RotateCcw, Smartphone, Volume2, VolumeX } from 'lucide-react';
import {
  WEATHER_CONFIG,
  getTrack,
  type CameraMode,
  type GameModeId,
  type WeatherId,
} from '../sim/catalog';
import { formatLapTime } from '../sim/LapManager';
import type { BikeGamepadInput } from '../sim/BikeGamepadInput';
import type { ViewportHudFrame } from '../scene/MxViewport';

interface RaceHudProps {
  hud: ViewportHudFrame;
  trackId: string;
  weather: WeatherId;
  gameMode: GameModeId;
  cameraMode: CameraMode;
  audioMuted: boolean;
  inputHub: BikeGamepadInput;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onResetGate: () => void;
  onPause: () => void;
}

const CAMERA_LABEL: Record<CameraMode, string> = {
  third_person: '3rd Person',
  close_follow: 'Close Chase',
  first_person: '1st Bar Cam',
};

export function RaceHud({
  hud,
  trackId,
  weather,
  gameMode,
  cameraMode,
  audioMuted,
  inputHub,
  onCycleCamera,
  onToggleMute,
  onResetGate,
  onPause,
}: RaceHudProps) {
  const { telemetry, race, gamepad } = hud;
  const track = getTrack(trackId);
  const weatherCfg = WEATHER_CONFIG[weather];

  const [touchVisible, setTouchVisible] = useState(false);

  useEffect(() => {
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (coarse) setTouchVisible(true);
  }, []);

  // Build compact SVG minimap spline path from track control points
  const minimapData = useMemo(() => {
    const pts = track.controlPoints;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const pad = 20;
    const spanX = Math.max(1, maxX - minX + pad * 2);
    const spanZ = Math.max(1, maxZ - minZ + pad * 2);
    const scale = 96 / Math.max(spanX, spanZ);

    const toSvg = (x: number, z: number): [number, number] => [
      10 + (x - minX + pad) * scale,
      10 + (z - minZ + pad) * scale,
    ];

    const polyPoints = pts.map(([x, z]) => toSvg(x, z).join(',')).join(' ');
    const startPt = toSvg(pts[0][0], pts[0][1]);
    return { polyPoints, startPt, toSvg };
  }, [track]);

  const [playerMapX, playerMapY] = minimapData.toSvg(telemetry.x, telemetry.z);
  const rpmPct = Math.max(0, Math.min(1, telemetry.rpm / Math.max(1, telemetry.redlineRpm)));
  const speedInt = Math.round(telemetry.speedKmh);
  const avgHealth = Math.round(
    (telemetry.damage.forkHealth + telemetry.damage.engineHealth + telemetry.damage.frameHealth) * 33.33,
  );
  const gearDisplay = telemetry.gear === 0 ? 'N' : String(telemetry.gear);

  const showRacePos = gameMode === 'career' || gameMode === 'championship';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left Timing Cluster */}
        <div className="bg-[#0D1117]/86 border border-white/12 rounded-lg px-3.5 py-2.5 min-w-[210px]">
          <div className="flex items-baseline justify-between gap-4 border-b border-white/10 pb-1.5 mb-1.5">
            {showRacePos ? (
              <div className="font-display text-lg font-bold tracking-tight text-white tabular-nums">
                POS <span className="text-orange-400">{race.position}</span>
                <span className="text-xs text-slate-400">/{race.totalRacers}</span>
              </div>
            ) : (
              <div className="font-display text-sm font-bold uppercase tracking-wider text-orange-400">
                {gameMode.replace('_', ' ')}
              </div>
            )}
            <div className="font-display text-base font-bold text-slate-100 tabular-nums">
              LAP {Math.min(race.currentLap, race.totalLaps)}
              <span className="text-xs text-slate-400">
                {gameMode === 'free_ride' || gameMode === 'practice' ? '' : `/${race.totalLaps}`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-4 text-xs font-mono-tabular">
            <div>
              <span className="text-[10px] text-slate-400 block">CURRENT</span>
              <span className="text-slate-100 font-bold">{formatLapTime(race.currentLapMs)}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">BEST LAP</span>
              <span className="text-emerald-400 font-bold">{formatLapTime(race.bestLapMs)}</span>
            </div>
          </div>

          <div className="mt-1.5 pt-1 border-t border-white/10 flex items-center justify-between text-[10px] font-mono-tabular uppercase tracking-wider text-slate-400">
            <span>{track.name}</span>
            <span className="text-orange-300">
              {telemetry.surface} {telemetry.isInBerm ? '· BERM' : ''} · {weatherCfg.label}
            </span>
          </div>
        </div>

        {/* Top-Right Compact Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5 bg-[#0D1117]/86 border border-white/12 rounded-lg p-1.5">
          <button
            type="button"
            onClick={onCycleCamera}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-white/5 hover:bg-white/15 text-xs font-medium text-slate-100 transition cursor-pointer"
            title="Switch Camera (C / R1)"
          >
            <Camera className="w-3.5 h-3.5 text-orange-400" />
            <span className="hidden sm:inline">{CAMERA_LABEL[cameraMode]}</span>
          </button>
          <button
            type="button"
            onClick={() => setTouchVisible((v) => !v)}
            className={`p-1.5 rounded transition cursor-pointer ${touchVisible ? 'bg-orange-500 text-slate-950' : 'bg-white/5 hover:bg-white/15 text-slate-200'}`}
            title="Toggle Touch Controls"
            aria-label="Toggle Touch Controls"
          >
            <Smartphone className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-200 transition cursor-pointer"
            title="Toggle Audio"
            aria-label="Toggle Audio"
          >
            {audioMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-slate-200" />}
          </button>
          <button
            type="button"
            onClick={onResetGate}
            className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-200 transition cursor-pointer"
            title="Restart Gate"
            aria-label="Restart Gate"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onPause}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold text-xs uppercase transition cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5 fill-slate-950" />
            <span className="hidden sm:inline">Pause</span>
          </button>
        </div>
      </div>

      {/* CENTER TRANSIENT CUES (Countdown / Crash / Air) */}
      <div className="flex flex-col items-center justify-center my-auto">
        {!race.gateDropped && (
          <div className="bg-[#0D1117]/90 border border-orange-500/50 rounded-xl px-7 py-4 text-center shadow-2xl">
            <div className="text-[11px] font-mono-tabular uppercase tracking-[0.25em] text-orange-400">
              Hold Throttle on Gate
            </div>
            <div className="font-display text-5xl font-bold italic text-white tabular-nums mt-1">
              {Math.max(1, Math.ceil(race.countdownSeconds))}
            </div>
          </div>
        )}
        {telemetry.crashed && (
          <div className="bg-[#1C1014]/92 border border-rose-500/60 rounded-lg px-5 py-2.5 text-center">
            <div className="font-display text-xl font-bold uppercase tracking-wider text-rose-400">
              Crashed — Recovering Bike
            </div>
            <div className="text-xs font-mono-tabular text-slate-300">
              Land straighter on jumps to avoid frame impact
            </div>
          </div>
        )}
      </div>

      {/* MOBILE TOUCH PEDALS / STEER (Optional or Coarse Pointer) */}
      {touchVisible && (
        <div className="pointer-events-auto flex items-end justify-between gap-4 pb-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onPointerDown={() => { inputHub.touchControls.steer = -1; }}
              onPointerUp={() => { inputHub.touchControls.steer = 0; }}
              onPointerLeave={() => { inputHub.touchControls.steer = 0; }}
              className="w-16 h-14 rounded-lg bg-[#0D1117]/88 border border-white/20 text-slate-100 font-display font-bold text-sm active:bg-orange-500 active:text-slate-950"
            >
              LEFT
            </button>
            <button
              type="button"
              onPointerDown={() => { inputHub.touchControls.steer = 1; }}
              onPointerUp={() => { inputHub.touchControls.steer = 0; }}
              onPointerLeave={() => { inputHub.touchControls.steer = 0; }}
              className="w-16 h-14 rounded-lg bg-[#0D1117]/88 border border-white/20 text-slate-100 font-display font-bold text-sm active:bg-orange-500 active:text-slate-950"
            >
              RIGHT
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onPointerDown={() => { inputHub.touchControls.clutch = 1; }}
              onPointerUp={() => { inputHub.touchControls.clutch = 0; }}
              onPointerLeave={() => { inputHub.touchControls.clutch = 0; }}
              className="w-14 h-14 rounded-lg bg-[#0D1117]/88 border border-white/20 text-amber-300 font-display font-bold text-xs active:bg-amber-400 active:text-slate-950"
            >
              CLUTCH
            </button>
            <button
              type="button"
              onPointerDown={() => { inputHub.touchControls.brake = 1; }}
              onPointerUp={() => { inputHub.touchControls.brake = 0; }}
              onPointerLeave={() => { inputHub.touchControls.brake = 0; }}
              className="w-16 h-14 rounded-lg bg-[#0D1117]/88 border border-rose-500/40 text-rose-300 font-display font-bold text-sm active:bg-rose-500 active:text-white"
            >
              BRAKE
            </button>
            <button
              type="button"
              onPointerDown={() => { inputHub.touchControls.throttle = 1; }}
              onPointerUp={() => { inputHub.touchControls.throttle = 0; }}
              onPointerLeave={() => { inputHub.touchControls.throttle = 0; }}
              className="w-20 h-16 rounded-lg bg-orange-500/90 border border-orange-300 text-slate-950 font-display font-bold text-sm active:bg-orange-400"
            >
              GAS
            </button>
          </div>
        </div>
      )}

      {/* BOTTOM BAR: Track Minimap + Motorsport Telemetry */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left Track Minimap */}
        <div className="bg-[#0D1117]/86 border border-white/12 rounded-lg p-2 hidden sm:block">
          <svg width="116" height="116" viewBox="0 0 116 116" aria-label="Track Minimap">
            <polygon
              points={minimapData.polyPoints}
              fill="none"
              stroke="rgba(148,163,184,0.35)"
              strokeWidth="4.5"
              strokeLinejoin="round"
            />
            <polygon
              points={minimapData.polyPoints}
              fill="none"
              stroke="rgba(248,250,252,0.55)"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <circle
              cx={minimapData.startPt[0]}
              cy={minimapData.startPt[1]}
              r="3"
              fill="#F8FAFC"
            />
            <circle cx={playerMapX} cy={playerMapY} r="4.5" fill="#F97316" stroke="#0B0D10" strokeWidth="1.5" />
          </svg>
        </div>

        {/* Bottom-Right Digital Tachometer & Gear */}
        <div className="ml-auto bg-[#0D1117]/88 border border-white/12 rounded-lg px-4 py-3 min-w-[235px]">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-slate-400">
                {gamepad.controllerType}
              </div>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="font-display text-4xl font-bold text-white tabular-nums leading-none">
                  {speedInt}
                </span>
                <span className="text-xs font-mono-tabular text-slate-400">KM/H</span>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center bg-orange-500 text-slate-950 rounded-md w-11 h-11 shrink-0">
              <span className="text-[9px] font-mono-tabular font-bold leading-none">GEAR</span>
              <span className="font-display text-2xl font-bold leading-none tabular-nums">
                {gearDisplay}
              </span>
            </div>
          </div>

          {/* RPM Segmented Strip */}
          <div className="mt-2.5">
            <div className="flex items-center justify-between text-[10px] font-mono-tabular text-slate-400 mb-1">
              <span>{Math.round(telemetry.rpm)} RPM</span>
              <span>BIKE {avgHealth}%</span>
            </div>
            <div className="h-2 w-full rounded bg-slate-800 overflow-hidden">
              <div
                className="h-full transition-all duration-75"
                style={{
                  width: `${Math.round(rpmPct * 100)}%`,
                  backgroundColor: rpmPct > 0.88 ? '#EF4444' : rpmPct > 0.65 ? '#F97316' : '#38BDF8',
                }}
              />
            </div>
          </div>

          {/* Throttle / Brake / Clutch micro bars */}
          <div className="mt-2 grid grid-cols-3 gap-2 text-[10px] font-mono-tabular text-slate-400">
            <div>
              <div className="flex justify-between">
                <span>THR</span>
                <span>{Math.round(telemetry.throttle * 100)}%</span>
              </div>
              <div className="h-1 bg-slate-800 rounded overflow-hidden mt-0.5">
                <div className="h-full bg-emerald-400" style={{ width: `${Math.round(telemetry.throttle * 100)}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between">
                <span>BRK</span>
                <span>{Math.round(Math.max(telemetry.frontBrake, telemetry.rearBrake) * 100)}%</span>
              </div>
              <div className="h-1 bg-slate-800 rounded overflow-hidden mt-0.5">
                <div
                  className="h-full bg-rose-500"
                  style={{ width: `${Math.round(Math.max(telemetry.frontBrake, telemetry.rearBrake) * 100)}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between">
                <span>CLU</span>
                <span>{Math.round(telemetry.clutch * 100)}%</span>
              </div>
              <div className="h-1 bg-slate-800 rounded overflow-hidden mt-0.5">
                <div className="h-full bg-amber-400" style={{ width: `${Math.round(telemetry.clutch * 100)}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
