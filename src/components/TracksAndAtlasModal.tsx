import { useEffect, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { ArrowLeft, CloudRain, Compass, Flag, MapPin, Play, Sparkles, Trophy } from 'lucide-react';
import {
  TRACKS,
  WEATHER_CONFIG,
  getEngineClass,
  getTrack,
  type EngineClassId,
  type GameModeId,
  type TrackSpec,
  type WeatherId,
} from '../sim/catalog';
import { formatLapTime } from '../sim/LapManager';
import { fetchTrackLeaderboard, type LeaderboardEntry } from '../services/SaveManager';

interface TracksAndAtlasModalProps {
  trackId: string;
  weather: WeatherId;
  gameMode: GameModeId;
  engineClass: EngineClassId;
  bestLapsByTrack: Record<string, number>;
  isSignedIn: boolean;
  onSelectTrack: (trackId: string) => void;
  onSelectWeather: (weather: WeatherId) => void;
  onSelectMode: (mode: GameModeId) => void;
  onLaunchRace: () => void;
  onClose: () => void;
}

const MODES: Array<{ id: GameModeId; label: string; desc: string }> = [
  { id: 'career', label: 'Career Moto', desc: 'Earn championship points vs 5 factory AI' },
  { id: 'championship', label: 'National', desc: '3-lap gate-drop moto vs full AI field' },
  { id: 'time_trial', label: 'Time Trial', desc: 'Solo hotlaps chasing track records' },
  { id: 'practice', label: 'Practice', desc: 'Immediate track entry for suspension tuning' },
  { id: 'free_ride', label: 'Free Ride', desc: 'Open terrain whips, scrubs & line exploration' },
];

const WEATHERS: WeatherId[] = ['clear', 'overcast', 'rain', 'golden_hour'];

interface TrackMarkerPinProps {
  track: TrackSpec;
  selected: boolean;
  infoOpen: boolean;
  onSelect: () => void;
  onCloseInfo: () => void;
}

function TrackMarkerPin({ track, selected, infoOpen, onSelect, onCloseInfo }: TrackMarkerPinProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: track.lat, lng: track.lng }}
        onClick={onSelect}
        title={`${track.name} — ${track.location}`}
      >
        <Pin
          background={selected ? '#F97316' : '#1E293B'}
          borderColor={selected ? '#FFEDD5' : '#94A3B8'}
          glyphColor={selected ? '#0B0D10' : '#F8FAFC'}
          scale={selected ? 1.25 : 1.0}
        />
      </AdvancedMarker>
      {infoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={240} onCloseClick={onCloseInfo}>
          <div className="text-slate-900 space-y-1 p-0.5">
            <div className="font-bold text-sm leading-tight">{track.name}</div>
            <div className="text-xs text-slate-600">{track.location}</div>
            <div className="text-[11px] font-medium text-orange-700 uppercase">
              {track.soilType} · {track.lengthMeters}m · {track.difficulty}
            </div>
            <div className="text-[11px] text-slate-700">{track.signatureFeature}</div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function TracksAndAtlasModal({
  trackId,
  weather,
  gameMode,
  engineClass,
  bestLapsByTrack,
  isSignedIn,
  onSelectTrack,
  onSelectWeather,
  onSelectMode,
  onLaunchRace,
  onClose,
}: TracksAndAtlasModalProps) {
  const [viewTab, setViewTab] = useState<'tracks' | 'atlas'>('tracks');
  const [infoTrackId, setInfoTrackId] = useState<string | null>(trackId);
  const [briefing, setBriefing] = useState<string | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [lbLoading, setLbLoading] = useState(false);

  const selectedTrack = getTrack(trackId);
  const engine = getEngineClass(engineClass);
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

  useEffect(() => {
    setBriefing(null);
    if (!isSignedIn) {
      setLeaderboard([]);
      return;
    }
    let active = true;
    setLbLoading(true);
    fetchTrackLeaderboard(trackId)
      .then((rows) => {
        if (active) setLeaderboard(rows);
      })
      .catch(() => {
        if (active) setLeaderboard([]);
      })
      .finally(() => {
        if (active) setLbLoading(false);
      });
    return () => {
      active = false;
    };
  }, [trackId, isSignedIn]);

  const requestBriefing = async () => {
    setBriefingLoading(true);
    try {
      const res = await fetch('/api/track/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trackName: selectedTrack.name,
          location: selectedTrack.location,
          soilType: selectedTrack.soilType,
          weather: WEATHER_CONFIG[weather].label,
          engineClass: engine.label,
        }),
      });
      const json = (await res.json()) as { briefing?: string; error?: string };
      if (!res.ok) throw new Error(json.error ?? 'Track briefing unavailable.');
      setBriefing(json.briefing ?? '');
    } catch (err) {
      setBriefing(err instanceof Error ? err.message : 'Track briefing unavailable.');
    } finally {
      setBriefingLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-5 bg-[#07090C]/78">
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col bg-[#0D1117] border border-white/15 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md bg-white/5 hover:bg-white/15 text-slate-200 transition cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-orange-400">
                10 National Circuits · Dynamic Weather &amp; Soil
              </div>
              <h2 className="font-display text-xl font-bold uppercase text-white">
                Tracks, Modes &amp; National Atlas
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewTab('tracks')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                viewTab === 'tracks' ? 'bg-orange-500 text-slate-950' : 'bg-white/8 text-slate-200 hover:bg-white/15'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Circuit Roster</span>
            </button>
            <button
              type="button"
              onClick={() => setViewTab('atlas')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                viewTab === 'atlas' ? 'bg-orange-500 text-slate-950' : 'bg-white/8 text-slate-200 hover:bg-white/15'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Google Maps Atlas</span>
            </button>
          </div>
        </div>

        {/* Mode & Weather Selector Strip */}
        <div className="px-5 py-3 border-b border-white/10 bg-[#0A0D12] flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMode(m.id)}
                title={m.desc}
                className={`px-3 py-1.5 rounded-md font-semibold transition cursor-pointer ${
                  gameMode === m.id
                    ? 'bg-orange-500/20 border border-orange-500 text-orange-300'
                    : 'bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <CloudRain className="w-3.5 h-3.5 text-slate-400 mr-1" />
            {WEATHERS.map((wId) => (
              <button
                key={wId}
                type="button"
                onClick={() => onSelectWeather(wId)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
                  weather === wId
                    ? 'bg-sky-500/20 border border-sky-400 text-sky-200'
                    : 'bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                {WEATHER_CONFIG[wId].label}
              </button>
            ))}
          </div>
        </div>

        {/* Main Body */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 7 cols: Track Roster OR Google Maps Atlas */}
          <div className="lg:col-span-7 space-y-3">
            {viewTab === 'tracks' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {TRACKS.map((t) => {
                  const selected = t.id === trackId;
                  const localBest = bestLapsByTrack[t.id] ?? null;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        onSelectTrack(t.id);
                        setInfoTrackId(t.id);
                      }}
                      className={`p-3 rounded-lg border text-left transition cursor-pointer ${
                        selected
                          ? 'border-orange-500 bg-orange-500/12'
                          : 'border-white/10 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-display font-bold text-sm text-white uppercase">
                            {t.name}
                          </div>
                          <div className="text-[11px] text-slate-400">{t.location}</div>
                        </div>
                        <span className="text-[10px] font-mono-tabular uppercase px-1.5 py-0.5 rounded bg-black/40 text-orange-300">
                          {t.soilType}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] font-mono-tabular text-slate-300">
                        <span>{t.lengthMeters}m · +{t.elevationGainM}m elev</span>
                        <span className="text-emerald-400">
                          {localBest ? formatLapTime(localBest) : t.difficulty}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl overflow-hidden border border-white/15 bg-[#12161E]" style={{ height: '430px', width: '100%' }}>
                {mapsApiKey ? (
                  <APIProvider apiKey={mapsApiKey} language="en" region="US">
                    <GoogleMap
                      mapId="DEMO_MAP_ID"
                      defaultCenter={{ lat: 39.5, lng: -98.35 }}
                      defaultZoom={4}
                      gestureHandling="greedy"
                      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                      style={{ width: '100%', height: '100%' }}
                    >
                      {TRACKS.map((t) => (
                        <TrackMarkerPin
                          key={t.id}
                          track={t}
                          selected={t.id === trackId}
                          infoOpen={infoTrackId === t.id}
                          onSelect={() => {
                            onSelectTrack(t.id);
                            setInfoTrackId(t.id);
                          }}
                          onCloseInfo={() => setInfoTrackId(null)}
                        />
                      ))}
                    </GoogleMap>
                  </APIProvider>
                ) : (
                  <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center space-y-2">
                    <MapPin className="w-8 h-8 text-orange-400" />
                    <div className="font-display font-bold text-base text-white uppercase">
                      Interactive National Track Atlas
                    </div>
                    <p className="text-xs text-slate-400 max-w-sm">
                      Configure <code className="text-orange-300">VITE_GOOGLE_MAPS_API_KEY</code> in the environment to load the live Google Maps track pins across all 10 US circuits.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right 5 cols: Selected Track Details, AI Coaching Briefing & Leaderboard */}
          <div className="lg:col-span-5 flex flex-col gap-3.5 text-xs">
            <div className="rounded-xl bg-[#141A24] border border-white/12 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-orange-400">
                    Selected Venue · {selectedTrack.difficulty}
                  </div>
                  <h3 className="font-display text-xl font-bold uppercase text-white">
                    {selectedTrack.name}
                  </h3>
                  <div className="text-slate-400">{selectedTrack.location}</div>
                </div>
                <div className="text-right font-mono-tabular">
                  <div className="text-[10px] text-slate-400">PERSONAL BEST</div>
                  <div className="text-sm font-bold text-emerald-400">
                    {formatLapTime(bestLapsByTrack[selectedTrack.id] ?? null)}
                  </div>
                </div>
              </div>

              <p className="text-slate-300 leading-relaxed">{selectedTrack.signatureFeature}</p>

              <div className="grid grid-cols-3 gap-2 pt-1 font-mono-tabular text-[11px]">
                <div className="rounded bg-black/30 p-2">
                  <div className="text-slate-400 text-[10px]">SOIL</div>
                  <div className="text-white uppercase font-semibold">{selectedTrack.soilType}</div>
                </div>
                <div className="rounded bg-black/30 p-2">
                  <div className="text-slate-400 text-[10px]">LENGTH</div>
                  <div className="text-white font-semibold">{selectedTrack.lengthMeters} m</div>
                </div>
                <div className="rounded bg-black/30 p-2">
                  <div className="text-slate-400 text-[10px]">COORDS</div>
                  <div className="text-white font-semibold">
                    {selectedTrack.lat.toFixed(2)}, {selectedTrack.lng.toFixed(2)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={requestBriefing}
                disabled={briefingLoading}
                className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-white/8 hover:bg-white/15 border border-white/12 text-slate-100 font-semibold transition cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                <span>{briefingLoading ? 'Generating Track Walk...' : 'AI Pro Track Walk Briefing'}</span>
              </button>

              {briefing && (
                <div className="rounded bg-black/35 border border-orange-500/30 p-2.5 text-slate-200 leading-relaxed">
                  {briefing}
                </div>
              )}
            </div>

            {/* Cloud Leaderboard */}
            <div className="rounded-xl bg-[#141A24] border border-white/12 p-4 flex-1 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-display font-bold uppercase text-slate-100 text-xs">
                  <Trophy className="w-3.5 h-3.5 text-orange-400" />
                  <span>Track Lap Leaderboard</span>
                </div>
                <span className="text-[10px] font-mono-tabular text-slate-400">
                  {isSignedIn ? 'Firestore Live' : 'Sign in for cloud'}
                </span>
              </div>

              {!isSignedIn ? (
                <div className="text-slate-400 py-3">
                  Sign in with Google on the Title Screen to upload fast laps and view verified global riders.
                </div>
              ) : lbLoading ? (
                <div className="text-slate-400 py-3">Loading lap records...</div>
              ) : leaderboard.length === 0 ? (
                <div className="text-slate-400 py-3">No cloud laps recorded yet on {selectedTrack.name}. Set the benchmark!</div>
              ) : (
                <div className="space-y-1 font-mono-tabular text-[11px]">
                  {leaderboard.map((row, i) => (
                    <div
                      key={row.id}
                      className="flex items-center justify-between py-1.5 px-2 rounded bg-black/30"
                    >
                      <span className="text-slate-200">
                        <span className="text-orange-400 font-bold mr-2">#{i + 1}</span>
                        #{row.riderNumber} {row.riderName} ({row.engineClass})
                      </span>
                      <span className="text-emerald-400 font-bold">{formatLapTime(row.lapTimeMs)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/10 bg-[#0A0D12] flex items-center justify-between gap-3">
          <div className="text-xs text-slate-400 hidden sm:block">
            {selectedTrack.features.map((f) => f.name).join(' · ')}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={onLaunchRace}
              className="flex items-center gap-2 px-5 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold uppercase tracking-wider text-xs transition cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-slate-950" />
              <span>Race {selectedTrack.name}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
