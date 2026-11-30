import type { SoilType, TireCompound, WeatherId } from './catalog';
import { WEATHER_CONFIG } from './catalog';

export interface TireGripResult {
  longitudinalGrip: number;
  lateralGrip: number;
  rollingResistance: number;
  roostIntensity: number; // 0..1
  slipRatio: number;
}

const SOIL_BASE_GRIP: Record<SoilType | 'grass', { long: number; lat: number; drag: number }> = {
  loam: { long: 1.05, lat: 1.04, drag: 0.032 },
  clay: { long: 0.98, lat: 0.96, drag: 0.025 },
  hardpack: { long: 0.88, lat: 0.9, drag: 0.018 },
  sand: { long: 0.82, lat: 0.78, drag: 0.068 },
  mud: { long: 0.68, lat: 0.64, drag: 0.055 },
  grass: { long: 0.72, lat: 0.68, drag: 0.045 },
};

const COMPOUND_AFFINITY: Record<TireCompound, Partial<Record<SoilType | 'grass', number>>> = {
  soft_sand: { sand: 1.18, mud: 1.16, loam: 1.04, hardpack: 0.84, clay: 0.92 },
  intermediate_loam: { loam: 1.12, clay: 1.08, sand: 0.95, hardpack: 0.98, mud: 0.96 },
  hardpack: { hardpack: 1.16, clay: 1.06, loam: 0.94, sand: 0.8, mud: 0.78 },
};

export function evaluateTirePhysics(
  surface: SoilType | 'grass',
  compound: TireCompound,
  weather: WeatherId,
  wheelTorqueNm: number,
  normalLoadN: number,
  forwardSpeedMs: number,
  lateralSlipAngleRad: number,
  isInBerm: boolean,
): TireGripResult {
  const base = SOIL_BASE_GRIP[surface] ?? SOIL_BASE_GRIP.loam;
  const affinity = COMPOUND_AFFINITY[compound][surface] ?? 1.0;
  const weatherGrip = WEATHER_CONFIG[weather].gripMultiplier;
  const bermBonus = isInBerm ? 1.28 : 1.0;

  const longitudinalGrip = base.long * affinity * weatherGrip;
  const lateralGrip = base.lat * affinity * weatherGrip * bermBonus;

  const tractionCapacityN = Math.max(120, normalLoadN * longitudinalGrip);
  const requestedDriveN = Math.abs(wheelTorqueNm) / 0.36;
  const rawSlip = requestedDriveN / tractionCapacityN;
  const slipRatio = Math.max(0, Math.min(1.5, rawSlip - 0.65));

  const lateralSlip = Math.min(1.0, Math.abs(lateralSlipAngleRad) * 1.4);
  const roostBase = Math.min(1.0, slipRatio * 0.85 + lateralSlip * 0.45);
  const speedFactor = Math.min(1.0, Math.max(0.25, Math.abs(forwardSpeedMs) / 14));
  const roostIntensity = surface === 'hardpack' ? roostBase * 0.45 * speedFactor : roostBase * speedFactor;

  return {
    longitudinalGrip,
    lateralGrip,
    rollingResistance: base.drag * (weather === 'rain' ? 1.25 : 1.0),
    roostIntensity,
    slipRatio,
  };
}
