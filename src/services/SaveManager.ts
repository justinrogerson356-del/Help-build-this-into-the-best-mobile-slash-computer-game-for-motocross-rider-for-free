import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_BIKE_SETUP,
  DEFAULT_CONTROLLER_SETTINGS,
  DEFAULT_GRAPHICS_SETTINGS,
  DEFAULT_RIDER_GEAR,
  type BikeSetupConfig,
  type ControllerSettings,
  type GameModeId,
  type GraphicsSettings,
  type RiderGearConfig,
  type WeatherId,
} from '../sim/catalog';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

const LOCAL_KEY = 'apex_mx_save_v1';

export interface LocalSaveBundle {
  bikeSetup: BikeSetupConfig;
  riderGear: RiderGearConfig;
  controllerSettings: ControllerSettings;
  graphicsSettings: GraphicsSettings;
  careerPoints: number;
  racesCompleted: number;
  wins: number;
  bestLapsByTrack: Record<string, number>;
  savedSetups: BikeSetupConfig[];
}

export interface LeaderboardEntry {
  id: string;
  userId: string;
  riderName: string;
  riderNumber: string;
  trackId: string;
  brandId: string;
  engineClass: string;
  lapTimeMs: number;
  weather: WeatherId;
}

export function loadLocalSave(): LocalSaveBundle {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) throw new Error('empty');
    const parsed = JSON.parse(raw) as Partial<LocalSaveBundle>;
    return {
      bikeSetup: { ...DEFAULT_BIKE_SETUP, ...(parsed.bikeSetup ?? {}) },
      riderGear: { ...DEFAULT_RIDER_GEAR, ...(parsed.riderGear ?? {}) },
      controllerSettings: {
        ...DEFAULT_CONTROLLER_SETTINGS,
        ...(parsed.controllerSettings ?? {}),
        bindings: {
          ...DEFAULT_CONTROLLER_SETTINGS.bindings,
          ...(parsed.controllerSettings?.bindings ?? {}),
        },
      },
      graphicsSettings: { ...DEFAULT_GRAPHICS_SETTINGS, ...(parsed.graphicsSettings ?? {}) },
      careerPoints: typeof parsed.careerPoints === 'number' ? parsed.careerPoints : 0,
      racesCompleted: typeof parsed.racesCompleted === 'number' ? parsed.racesCompleted : 0,
      wins: typeof parsed.wins === 'number' ? parsed.wins : 0,
      bestLapsByTrack: parsed.bestLapsByTrack ?? {},
      savedSetups: Array.isArray(parsed.savedSetups) ? parsed.savedSetups : [],
    };
  } catch {
    return {
      bikeSetup: { ...DEFAULT_BIKE_SETUP },
      riderGear: { ...DEFAULT_RIDER_GEAR },
      controllerSettings: { ...DEFAULT_CONTROLLER_SETTINGS },
      graphicsSettings: { ...DEFAULT_GRAPHICS_SETTINGS },
      careerPoints: 0,
      racesCompleted: 0,
      wins: 0,
      bestLapsByTrack: {},
      savedSetups: [],
    };
  }
}

export function persistLocalSave(bundle: LocalSaveBundle): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota restrictions
  }
}

function sanitizeId(raw: string, maxLen = 64): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return clean || 'item_1';
}

function sanitizeRiderNumber(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '').slice(0, 3);
  return digits || '23';
}

function sanitizeHexColor(raw: string, fallback = '#F97316'): string {
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : fallback;
}

function clampNum(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number.isFinite(v) ? v : min));
}

export async function ensureRiderProfile(
  uid: string,
  displayName: string,
  email: string | null,
  riderNumber: string,
): Promise<{ careerPoints: number; racesCompleted: number; wins: number; riderNumber: string } | null> {
  const userPath = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        careerPoints: Number(data.careerPoints ?? 0),
        racesCompleted: Number(data.racesCompleted ?? 0),
        wins: Number(data.wins ?? 0),
        riderNumber: String(data.riderNumber ?? riderNumber),
      };
    }

    const payload: Record<string, unknown> = {
      uid: sanitizeId(uid, 128),
      displayName: (displayName || 'MX Rider').slice(0, 64),
      riderNumber: sanitizeRiderNumber(riderNumber),
      careerPoints: 0,
      racesCompleted: 0,
      wins: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (email) {
      payload.email = email.slice(0, 120);
    }

    await setDoc(ref, payload);
    return { careerPoints: 0, racesCompleted: 0, wins: 0, riderNumber: sanitizeRiderNumber(riderNumber) };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function saveBikeSetupToCloud(setup: BikeSetupConfig): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const setupId = sanitizeId(setup.id, 64);
  const path = `users/${user.uid}/setups/${setupId}`;
  try {
    const payload = {
      id: setupId,
      ownerId: user.uid,
      name: (setup.name || 'Custom Build').slice(0, 48),
      brandId: setup.brandId,
      engineClass: setup.engineClass,
      plasticsColor: sanitizeHexColor(setup.plasticsColor),
      graphicsKit: (setup.graphicsKit || 'factory_team').slice(0, 32),
      exhaustType: (setup.exhaustType || 'titanium_pro').slice(0, 32),
      rimColor: sanitizeHexColor(setup.rimColor, '#18181B'),
      tireCompound: setup.tireCompound,
      forkSpringRate: clampNum(setup.forkSpringRate, 0.5, 2.5),
      shockSpringRate: clampNum(setup.shockSpringRate, 0.5, 2.5),
      reboundDamping: clampNum(setup.reboundDamping, 0.3, 2.5),
      compressionDamping: clampNum(setup.compressionDamping, 0.3, 2.5),
      sprocketRatio: clampNum(setup.sprocketRatio, 0.7, 1.4),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', user.uid, 'setups', setupId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function recordRaceResultToCloud(params: {
  mode: GameModeId;
  trackId: string;
  position: number;
  totalLaps: number;
  bestLapMs: number | null;
  totalTimeMs: number;
  damagePercent: number;
  pointsEarned: number;
  brandId: BikeSetupConfig['brandId'];
  engineClass: BikeSetupConfig['engineClass'];
  weather: WeatherId;
  riderName: string;
  riderNumber: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const sessionId = `race_${Date.now()}`;
  const careerPath = `users/${user.uid}/career/${sessionId}`;

  try {
    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);
    const prevPoints = Number(userSnap.data()?.careerPoints ?? 0);
    const prevRaces = Number(userSnap.data()?.racesCompleted ?? 0);
    const prevWins = Number(userSnap.data()?.wins ?? 0);

    await updateDoc(userRef, {
      careerPoints: Math.min(1000000, prevPoints + Math.max(0, Math.round(params.pointsEarned))),
      racesCompleted: Math.min(100000, prevRaces + 1),
      wins: Math.min(100000, prevWins + (params.position === 1 ? 1 : 0)),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'users', user.uid, 'career', sessionId), {
      id: sessionId,
      ownerId: user.uid,
      mode: params.mode,
      trackId: sanitizeId(params.trackId, 32),
      position: Math.max(1, Math.min(20, Math.round(params.position))),
      totalLaps: Math.max(1, Math.min(30, Math.round(params.totalLaps))),
      bestLapMs: Math.max(10000, Math.min(3600000, Math.round(params.bestLapMs ?? params.totalTimeMs))),
      totalTimeMs: Math.max(10000, Math.min(10800000, Math.round(params.totalTimeMs))),
      damagePercent: clampNum(params.damagePercent, 0, 100),
      pointsEarned: Math.max(0, Math.min(100, Math.round(params.pointsEarned))),
      createdAt: serverTimestamp(),
    });

    if (params.bestLapMs && params.bestLapMs >= 15000 && params.bestLapMs <= 3600000) {
      const recId = sanitizeId(`${params.trackId}_${user.uid}_${Date.now()}`, 64);
      const recPath = `lapRecords/${recId}`;
      try {
        await setDoc(doc(db, 'lapRecords', recId), {
          id: recId,
          userId: user.uid,
          riderName: (params.riderName || user.displayName || 'MX Rider').slice(0, 48),
          riderNumber: sanitizeRiderNumber(params.riderNumber),
          trackId: sanitizeId(params.trackId, 32),
          brandId: params.brandId,
          engineClass: params.engineClass,
          lapTimeMs: Math.round(params.bestLapMs),
          weather: params.weather,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, recPath);
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, careerPath);
  }
}

export async function fetchTrackLeaderboard(trackId: string): Promise<LeaderboardEntry[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const path = 'lapRecords';
  try {
    const q = query(
      collection(db, 'lapRecords'),
      where('trackId', '==', trackId),
      where('lapTimeMs', '>=', 15000),
      orderBy('lapTimeMs', 'asc'),
      limit(10),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
