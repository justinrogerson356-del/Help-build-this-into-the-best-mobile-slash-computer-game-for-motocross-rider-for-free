import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  DEFAULT_BIKE_SETUP,
  DEFAULT_CONTROLLER_SETTINGS,
  DEFAULT_GRAPHICS_SETTINGS,
  DEFAULT_RIDER_GEAR,
  TRACKS,
  type BikeSetupConfig,
  type CameraMode,
  type ControllerSettings,
  type GameModeId,
  type GraphicsSettings,
  type RiderGearConfig,
  type WeatherId,
} from './sim/catalog';
import { BikeGamepadInput } from './sim/BikeGamepadInput';
import { AudioEngine } from './sim/AudioEngine';
import type { RaceSnapshot } from './sim/LapManager';
import type { BikeTelemetrySnapshot } from './sim/BikeController';
import {
  signInWithGoogle,
  signOutRider,
  auth,
} from './services/firebase';
import {
  ensureRiderProfile,
  loadLocalSave,
  persistLocalSave,
  recordRaceResultToCloud,
  saveBikeSetupToCloud,
  type LocalSaveBundle,
} from './services/SaveManager';
import { MxViewport, type SimScreenState, type ViewportHudFrame } from './scene/MxViewport';
import { TitleScreen } from './components/TitleScreen';
import { RaceHud } from './components/RaceHud';
import { GarageOverlay } from './components/GarageOverlay';
import { TracksAndAtlasModal } from './components/TracksAndAtlasModal';
import { SettingsModal } from './components/SettingsModal';
import { PauseAndResultsModal } from './components/PauseAndResultsModal';

const CAMERA_ORDER: CameraMode[] = ['third_person', 'close_follow', 'first_person'];

export default function App() {
  const initialSave = useMemo<LocalSaveBundle>(() => loadLocalSave(), []);

  const [screenState, setScreenState] = useState<SimScreenState>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });

  const [trackId, setTrackId] = useState<string>(TRACKS[0].id);
  const [weather, setWeather] = useState<WeatherId>('clear');
  const [gameMode, setGameMode] = useState<GameModeId>('championship');

  const [bikeSetup, setBikeSetup] = useState<BikeSetupConfig>(initialSave.bikeSetup ?? DEFAULT_BIKE_SETUP);
  const [riderGear, setRiderGear] = useState<RiderGearConfig>(initialSave.riderGear ?? DEFAULT_RIDER_GEAR);
  const [controllerSettings, setControllerSettings] = useState<ControllerSettings>(
    initialSave.controllerSettings ?? DEFAULT_CONTROLLER_SETTINGS,
  );
  const [graphicsSettings, setGraphicsSettings] = useState<GraphicsSettings>(
    initialSave.graphicsSettings ?? DEFAULT_GRAPHICS_SETTINGS,
  );
  const [careerPoints, setCareerPoints] = useState<number>(initialSave.careerPoints);
  const [racesCompleted, setRacesCompleted] = useState<number>(initialSave.racesCompleted);
  const [wins, setWins] = useState<number>(initialSave.wins);
  const [bestLapsByTrack, setBestLapsByTrack] = useState<Record<string, number>>(initialSave.bestLapsByTrack);
  const [savedSetups, setSavedSetups] = useState<BikeSetupConfig[]>(initialSave.savedSetups);

  const [resetSignal, setResetSignal] = useState(0);
  const [cameraCycleSignal, setCameraCycleSignal] = useState(0);
  const [hudFrame, setHudFrame] = useState<ViewportHudFrame | null>(null);
  const [finishRace, setFinishRace] = useState<RaceSnapshot | null>(null);
  const [finishTelemetry, setFinishTelemetry] = useState<BikeTelemetrySnapshot | null>(null);
  const [lastPointsAwarded, setLastPointsAwarded] = useState(0);

  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const inputHub = useMemo(() => new BikeGamepadInput(), []);
  const audioEngine = useMemo(() => new AudioEngine(), []);

  // Keep a ref to latest save state for local persistence
  const saveRef = useRef<LocalSaveBundle>(initialSave);
  saveRef.current = {
    bikeSetup,
    riderGear,
    controllerSettings,
    graphicsSettings,
    careerPoints,
    racesCompleted,
    wins,
    bestLapsByTrack,
    savedSetups,
  };

  useEffect(() => {
    persistLocalSave(saveRef.current);
  }, [
    bikeSetup,
    riderGear,
    controllerSettings,
    graphicsSettings,
    careerPoints,
    racesCompleted,
    wins,
    bestLapsByTrack,
    savedSetups,
  ]);

  // Attach/detach unified Keyboard + Gamepad input hub
  useEffect(() => {
    inputHub.attach();
    return () => {
      inputHub.detach();
      audioEngine.dispose();
    };
  }, [inputHub, audioEngine]);

  // Sync audio mute/volume
  useEffect(() => {
    audioEngine.setMuted(graphicsSettings.audioMuted);
    audioEngine.setVolume(graphicsSettings.masterVolume);
  }, [audioEngine, graphicsSettings.audioMuted, graphicsSettings.masterVolume]);

  // Sync document.body.dataset.state ('title' | 'playing' | 'paused' | 'gameover')
  useEffect(() => {
    const mappedState =
      screenState === 'playing' || screenState === 'paused' || screenState === 'gameover'
        ? screenState
        : 'title';
    document.body.dataset.state = mappedState;
  }, [screenState]);

  // Listen for Google Maps Platform quota limit events
  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Firebase Auth listener + rider profile bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        void ensureRiderProfile(
          firebaseUser.uid,
          firebaseUser.displayName ?? riderGear.riderName,
          firebaseUser.email,
          riderGear.riderNumber,
        )
          .then((profile) => {
            if (profile) {
              setCareerPoints((prev) => Math.max(prev, profile.careerPoints));
              setRacesCompleted((prev) => Math.max(prev, profile.racesCompleted));
              setWins((prev) => Math.max(prev, profile.wins));
            }
          })
          .catch(() => {
            // Handled via ErrorBoundary or non-blocking offline mode
          });
      }
    });
    return () => unsub();
  }, [riderGear.riderName, riderGear.riderNumber]);

  const handleStartRace = useCallback(() => {
    audioEngine.unlock();
    setFinishRace(null);
    setFinishTelemetry(null);
    setResetSignal((s) => s + 1);
    setScreenState('playing');
  }, [audioEngine]);

  const handleCycleCamera = useCallback(() => {
    setControllerSettings((prev) => {
      const idx = CAMERA_ORDER.indexOf(prev.cameraMode);
      const next = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
      return { ...prev, cameraMode: next };
    });
    setCameraCycleSignal((s) => s + 1);
  }, []);

  const handlePauseToggle = useCallback(() => {
    setScreenState((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
  }, []);

  const handleRaceFinish = useCallback(
    (race: RaceSnapshot, telemetry: BikeTelemetrySnapshot) => {
      const points = Math.max(5, (race.totalRacers - race.position + 1) * 10);
      setLastPointsAwarded(points);
      setFinishRace(race);
      setFinishTelemetry(telemetry);
      setCareerPoints((p) => p + points);
      setRacesCompleted((r) => r + 1);
      if (race.position === 1) setWins((w) => w + 1);

      const best = race.bestLapMs;
      if (best !== null) {
        setBestLapsByTrack((prev) => {
          const cur = prev[trackId];
          if (!cur || best < cur) {
            return { ...prev, [trackId]: best };
          }
          return prev;
        });
      }

      const avgDmg =
        100 -
        ((telemetry.damage.forkHealth + telemetry.damage.engineHealth + telemetry.damage.frameHealth) * 33.33);

      void recordRaceResultToCloud({
        mode: gameMode,
        trackId,
        position: race.position,
        totalLaps: race.totalLaps,
        bestLapMs: race.bestLapMs,
        totalTimeMs: race.totalRaceMs,
        damagePercent: Math.max(0, Math.min(100, avgDmg)),
        pointsEarned: points,
        brandId: bikeSetup.brandId,
        engineClass: bikeSetup.engineClass,
        weather,
        riderName: riderGear.riderName,
        riderNumber: riderGear.riderNumber,
      }).catch(() => {
        // Local progression already saved
      });

      setScreenState('gameover');
    },
    [trackId, gameMode, bikeSetup.brandId, bikeSetup.engineClass, weather, riderGear.riderName, riderGear.riderNumber],
  );

  const handleSaveSetup = useCallback(async (setup: BikeSetupConfig) => {
    setSavedSetups((prev) => {
      const filtered = prev.filter((item) => item.id !== setup.id);
      return [setup, ...filtered].slice(0, 12);
    });
    await saveBikeSetupToCloud(setup);
  }, []);

  const handleSignIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in popup was cancelled.');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthError(null);
    try {
      await signOutRider();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to sign out.');
    }
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0B0D10]">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Always-mounted Live 3D Motocross Viewport */}
      <MxViewport
        screenState={screenState}
        trackId={trackId}
        weather={weather}
        gameMode={gameMode}
        bikeSetup={bikeSetup}
        riderGear={riderGear}
        controllerSettings={controllerSettings}
        graphicsSettings={graphicsSettings}
        resetSignal={resetSignal}
        cameraCycleSignal={cameraCycleSignal}
        inputHub={inputHub}
        audioEngine={audioEngine}
        onHudUpdate={setHudFrame}
        onRaceFinish={handleRaceFinish}
        onPauseToggle={handlePauseToggle}
        onCameraCycle={handleCycleCamera}
      />

      {screenState === 'title' && (
        <TitleScreen
          bikeSetup={bikeSetup}
          riderGear={riderGear}
          trackId={trackId}
          weather={weather}
          gameMode={gameMode}
          careerPoints={careerPoints}
          wins={wins}
          user={user}
          authError={authError}
          onStartRace={handleStartRace}
          onOpenGarage={() => setScreenState('garage')}
          onOpenTracks={() => setScreenState('tracks')}
          onOpenSettings={() => setScreenState('settings')}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
        />
      )}

      {screenState === 'playing' && hudFrame && (
        <RaceHud
          hud={hudFrame}
          trackId={trackId}
          weather={weather}
          gameMode={gameMode}
          cameraMode={controllerSettings.cameraMode}
          audioMuted={graphicsSettings.audioMuted}
          inputHub={inputHub}
          onCycleCamera={handleCycleCamera}
          onToggleMute={() =>
            setGraphicsSettings((g) => ({ ...g, audioMuted: !g.audioMuted }))
          }
          onResetGate={handleStartRace}
          onPause={() => setScreenState('paused')}
        />
      )}

      {screenState === 'garage' && (
        <GarageOverlay
          bikeSetup={bikeSetup}
          riderGear={riderGear}
          trackId={trackId}
          weather={weather}
          lastTopSpeedKmh={hudFrame?.telemetry.topSpeedKmh ?? 0}
          lastAvgWheelSpin={hudFrame?.telemetry.avgWheelSpin ?? 0}
          onChangeBike={setBikeSetup}
          onChangeGear={setRiderGear}
          onSaveSetup={handleSaveSetup}
          onClose={() => setScreenState('title')}
          onRideNow={handleStartRace}
        />
      )}

      {screenState === 'tracks' && (
        <TracksAndAtlasModal
          trackId={trackId}
          weather={weather}
          gameMode={gameMode}
          engineClass={bikeSetup.engineClass}
          bestLapsByTrack={bestLapsByTrack}
          isSignedIn={Boolean(user)}
          onSelectTrack={setTrackId}
          onSelectWeather={setWeather}
          onSelectMode={setGameMode}
          onLaunchRace={handleStartRace}
          onClose={() => setScreenState('title')}
        />
      )}

      {screenState === 'settings' && (
        <SettingsModal
          controllerSettings={controllerSettings}
          graphicsSettings={graphicsSettings}
          inputHub={inputHub}
          onChangeController={setControllerSettings}
          onChangeGraphics={setGraphicsSettings}
          onClose={() => setScreenState('title')}
        />
      )}

      {(screenState === 'paused' || screenState === 'gameover') && (
        <PauseAndResultsModal
          mode={screenState}
          trackId={trackId}
          gameMode={gameMode}
          race={finishRace ?? hudFrame?.race ?? null}
          telemetry={finishTelemetry ?? hudFrame?.telemetry ?? null}
          pointsAwarded={lastPointsAwarded}
          onResume={() => setScreenState('playing')}
          onRestartGate={handleStartRace}
          onOpenGarage={() => setScreenState('garage')}
          onOpenTracks={() => setScreenState('tracks')}
          onReturnTitle={() => setScreenState('title')}
        />
      )}
    </div>
  );
}
