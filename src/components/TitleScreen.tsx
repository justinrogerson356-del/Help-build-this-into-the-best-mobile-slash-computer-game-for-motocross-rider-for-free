import { useEffect } from 'react';
import { LogIn, LogOut, Map as MapIcon, Play, Settings, Trophy, Wrench } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  getEngineClass,
  getManufacturer,
  getTrack,
  WEATHER_CONFIG,
  type BikeSetupConfig,
  type GameModeId,
  type RiderGearConfig,
  type WeatherId,
} from '../sim/catalog';

interface TitleScreenProps {
  bikeSetup: BikeSetupConfig;
  riderGear: RiderGearConfig;
  trackId: string;
  weather: WeatherId;
  gameMode: GameModeId;
  careerPoints: number;
  wins: number;
  user: User | null;
  authError: string | null;
  onStartRace: () => void;
  onOpenGarage: () => void;
  onOpenTracks: () => void;
  onOpenSettings: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

const MODE_LABELS: Record<GameModeId, string> = {
  career: 'Career Moto',
  championship: 'National Championship',
  time_trial: 'Time Trial',
  practice: 'Open Practice',
  free_ride: 'Free Ride',
};

export function TitleScreen({
  bikeSetup,
  riderGear,
  trackId,
  weather,
  gameMode,
  careerPoints,
  wins,
  user,
  authError,
  onStartRace,
  onOpenGarage,
  onOpenTracks,
  onOpenSettings,
  onSignIn,
  onSignOut,
}: TitleScreenProps) {
  const brand = getManufacturer(bikeSetup.brandId);
  const engine = getEngineClass(bikeSetup.engineClass);
  const track = getTrack(trackId);
  const weatherInfo = WEATHER_CONFIG[weather];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStartRace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStartRace]);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 md:p-9">
      {/* Top Bar: Rider Profile & Auth */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-3 bg-[#0E131B]/88 border border-white/10 rounded-lg px-3.5 py-2">
          <Trophy className="w-4 h-4 text-orange-400 shrink-0" />
          <div className="text-xs leading-tight">
            <div className="font-display font-bold tracking-wider uppercase text-slate-100">
              #{riderGear.riderNumber} {riderGear.riderName}
            </div>
            <div className="font-mono-tabular text-[11px] text-slate-400">
              {careerPoints} PTS · {wins} WINS
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          {user ? (
            <div className="flex items-center gap-2.5 bg-[#0E131B]/88 border border-white/10 rounded-lg px-3.5 py-2">
              <div className="text-right leading-tight">
                <div className="text-xs font-semibold text-slate-100">
                  {user.displayName ?? 'Verified Rider'}
                </div>
                <div className="text-[11px] text-emerald-400 font-mono-tabular">
                  Cloud Sync Active
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-300 transition cursor-pointer"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="flex items-center gap-2 bg-[#0E131B]/90 hover:bg-[#171F2C] border border-white/15 rounded-lg px-3.5 py-2 text-xs font-semibold text-slate-100 transition cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-orange-400" />
              <span>Sign In for Cloud Leaderboards</span>
            </button>
          )}
          {authError && (
            <div className="text-[11px] text-rose-300 bg-[#1B1014]/95 border border-rose-500/30 rounded px-2.5 py-1 max-w-xs text-right">
              {authError}
            </div>
          )}
        </div>
      </div>

      {/* Left-docked Hero Lockup + Menu Stack (leaves right/center 3D bike showcase open) */}
      <div className="pointer-events-auto max-w-md space-y-5 my-auto">
        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-2.5">
            <svg
              width="38"
              height="38"
              viewBox="0 0 40 40"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                d="M6 31L18.5 7H25.5L13 31H6Z"
                fill="#F97316"
              />
              <path
                d="M17 31L26.5 13H33.5L24 31H17Z"
                fill="#F8FAFC"
              />
              <path
                d="M4 34H36"
                stroke="#F97316"
                strokeWidth="2.5"
                strokeLinecap="square"
              />
            </svg>
            <div>
              <div className="text-[11px] font-mono-tabular uppercase tracking-[0.22em] text-orange-400">
                Motocross Physics Simulator
              </div>
              <h1 className="font-display text-4xl sm:text-5xl font-bold italic uppercase tracking-tight text-white leading-none">
                APEX MX
              </h1>
            </div>
          </div>

          <div className="bg-[#0E131B]/88 border-l-2 border-orange-500 pl-3.5 pr-4 py-2.5 rounded-r-lg space-y-0.5">
            <div className="text-xs font-mono-tabular uppercase tracking-wider text-slate-400">
              {MODE_LABELS[gameMode]} · {weatherInfo.label}
            </div>
            <div className="font-display text-base font-bold text-slate-100">
              {brand.name} {brand.models[bikeSetup.engineClass]} ({engine.shortLabel})
            </div>
            <div className="text-xs text-slate-300">
              {track.name} — {track.location}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 max-w-xs">
          <button
            type="button"
            data-start="true"
            onClick={onStartRace}
            className="flex items-center justify-between px-5 py-3.5 rounded-lg bg-orange-500 hover:bg-orange-400 active:translate-y-px text-slate-950 font-display font-bold uppercase tracking-wider text-base shadow-lg transition cursor-pointer"
          >
            <span>Drop the Gate</span>
            <Play className="w-5 h-5 fill-slate-950" />
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onOpenGarage}
              className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-lg bg-[#0E131B]/90 hover:bg-[#18202D] border border-white/12 text-slate-100 text-xs font-semibold transition cursor-pointer"
            >
              <Wrench className="w-4 h-4 text-orange-400" />
              <span>Garage</span>
            </button>
            <button
              type="button"
              onClick={onOpenTracks}
              className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-lg bg-[#0E131B]/90 hover:bg-[#18202D] border border-white/12 text-slate-100 text-xs font-semibold transition cursor-pointer"
            >
              <MapIcon className="w-4 h-4 text-orange-400" />
              <span>Tracks</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-lg bg-[#0E131B]/90 hover:bg-[#18202D] border border-white/12 text-slate-100 text-xs font-semibold transition cursor-pointer"
            >
              <Settings className="w-4 h-4 text-orange-400" />
              <span>Controls</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom single-line controls hint */}
      <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-300 bg-[#0E131B]/82 border border-white/10 rounded-lg px-3.5 py-2 self-start">
        <span>
          WASD / R2-L2 Ride · Space Rear Brake · Shift Clutch · E/Q Shift · I/K/J/L Whip &amp; Scrub · C Camera · Enter Start
        </span>
      </div>
    </div>
  );
}
