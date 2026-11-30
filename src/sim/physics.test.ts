import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BIKE_SETUP,
  ENGINE_CLASSES,
  MANUFACTURERS,
  TRACKS,
  getEngineClass,
  getTrack,
} from './catalog';
import { BikeEngine, evaluateTorqueCurve } from './BikeEngine';
import { Transmission } from './Transmission';
import { Suspension } from './Suspension';
import { evaluateTirePhysics } from './TirePhysics';
import { TrackSurface } from './TrackSurface';
import { BikeController, type BikeInputFrame } from './BikeController';
import { LapManager, formatLapTime } from './LapManager';

const IDLE_INPUT: BikeInputFrame = {
  throttle: 0,
  frontBrake: 0,
  rearBrake: 0,
  clutch: 0,
  steer: 0,
  riderLeanX: 0,
  riderLeanY: 0,
  shiftUpJustPressed: false,
  shiftDownJustPressed: false,
  resetJustPressed: false,
};

test('catalog includes all 10 manufacturers, 7 engine classes, and 10 tracks', () => {
  assert.equal(MANUFACTURERS.length, 10);
  assert.equal(ENGINE_CLASSES.length, 7);
  assert.equal(TRACKS.length, 10);
});

test('2-stroke and 4-stroke torque curves behave distinctly', () => {
  const spec250_2t = getEngineClass('250cc_2t');
  const spec450_4t = getEngineClass('450cc_4t');

  const low2T = evaluateTorqueCurve(spec250_2t, spec250_2t.idleRpm + 800);
  const peak2T = evaluateTorqueCurve(spec250_2t, spec250_2t.peakTorqueRpm);
  assert.ok(peak2T > low2T * 1.5, '2-stroke should surge sharply into powerband');

  const low4T = evaluateTorqueCurve(spec450_4t, spec450_4t.idleRpm + 1400);
  const peak4T = evaluateTorqueCurve(spec450_4t, spec450_4t.peakTorqueRpm);
  assert.ok(low4T > peak4T * 0.55, '4-stroke should deliver strong low-end tractor torque');
});

test('transmission shifts gears and computes wheel torque with clutch modulation', () => {
  const spec = getEngineClass('125cc_2t');
  const tx = new Transmission(spec, 1.05);
  assert.equal(tx.gear, 1);
  tx.shiftUp();
  assert.equal(tx.gear, 2);
  tx.shiftDown();
  tx.shiftDown();
  assert.equal(tx.gear, 0); // Neutral
  assert.equal(tx.computeRearWheelTorque(30, 0), 0);

  tx.shiftUp();
  const fullEngaged = tx.computeRearWheelTorque(30, 0);
  const halfClutch = tx.computeRearWheelTorque(30, 0.5);
  assert.ok(fullEngaged > halfClutch && halfClutch > 0);
});

test('suspension detects bottom-out and applies rebound damping', () => {
  const susp = new Suspension({
    maxTravelM: 0.3,
    baseSpringK: 4200,
    baseDamperC: 350,
    springRateMult: 1.0,
    compressionMult: 1.0,
    reboundMult: 1.0,
  });
  const normal = susp.step(0.016, 0.12);
  assert.equal(normal.bottomedOut, false);
  assert.ok(normal.forceN > 0);

  const bottom = susp.step(0.016, 0.3);
  assert.equal(bottom.bottomedOut, true);
  assert.ok(bottom.forceN > normal.forceN * 2);
});

test('tire physics varies grip across loam, sand, rain, and berms', () => {
  const loamClear = evaluateTirePhysics('loam', 'intermediate_loam', 'clear', 220, 1750, 12, 0.1, false);
  const mudRain = evaluateTirePhysics('mud', 'hardpack', 'rain', 220, 1750, 12, 0.1, false);
  const bermBoost = evaluateTirePhysics('loam', 'intermediate_loam', 'clear', 220, 1750, 12, 0.2, true);

  assert.ok(loamClear.longitudinalGrip > mudRain.longitudinalGrip);
  assert.ok(bermBoost.lateralGrip > loamClear.lateralGrip);
});

test('track surface samples valid terrain height, normal, and rut deformation', () => {
  const track = getTrack('redbud');
  const surface = new TrackSurface(track);
  const start = surface.getStartPose();
  const q1 = surface.getTerrainHeightAndNormal(start.x, start.z);
  assert.equal(q1.surface, 'loam');
  assert.ok(Math.abs(Math.hypot(q1.normalX, q1.normalY, q1.normalZ) - 1) < 0.02);

  surface.deformRut(start.x, start.z, 0.1);
  const q2 = surface.getTerrainHeightAndNormal(start.x, start.z);
  assert.ok(q2.height < q1.height);
});

test('bike controller accelerates on throttle, survives zero-input frames, and builds speed', () => {
  const track = getTrack('redbud');
  const surface = new TrackSurface(track);
  const bike = new BikeController(DEFAULT_BIKE_SETUP);
  const start = surface.getStartPose();
  bike.spawnAt(start.x, start.y, start.z, start.yaw);

  // Survive 2 seconds with zero input
  for (let i = 0; i < 120; i++) {
    const t = bike.step(1 / 60, IDLE_INPUT, surface, 'clear', {
      autoClutch: true,
      autoShift: true,
      gateDropped: true,
    });
    assert.equal(t.crashed, false);
  }

  // Apply full throttle for 2 seconds
  const fullThrottle: BikeInputFrame = { ...IDLE_INPUT, throttle: 1 };
  let lastSpeed = 0;
  for (let i = 0; i < 120; i++) {
    const t = bike.step(1 / 60, fullThrottle, surface, 'clear', {
      autoClutch: true,
      autoShift: true,
      gateDropped: true,
    });
    lastSpeed = t.speedKmh;
  }
  assert.ok(lastSpeed > 35, `Expected bike to exceed 35 km/h under full throttle, got ${lastSpeed}`);
});

test('lap manager counts down gate drop, tracks sectors, and finishes race', () => {
  const laps = new LapManager(2, 'championship');
  assert.equal(laps.gateDropped, false);
  let snap = laps.step(3.1, 0.01, [0.01]);
  assert.equal(snap.gateDropped, true);

  // Progress through sectors on lap 1 -> finish lap 1 -> lap 2 -> finish race
  laps.step(10, 0.35, [0.3]);
  laps.step(10, 0.7, [0.65]);
  snap = laps.step(10, 0.02, [0.95]);
  assert.equal(snap.currentLap, 2);
  assert.equal(snap.lapTimes.length, 1);

  laps.step(10, 0.36, [1.2]);
  laps.step(10, 0.72, [1.6]);
  snap = laps.step(10, 0.03, [1.9]);
  assert.equal(snap.finished, true);
  assert.equal(snap.lapTimes.length, 2);
  assert.equal(formatLapTime(65430), '1:05.43');
});

test('bike engine revs cleanly toward redline when clutched', () => {
  const spec = getEngineClass('250cc_4t');
  const engine = new BikeEngine(spec);
  for (let i = 0; i < 60; i++) {
    engine.step(1 / 60, 1.0, spec.idleRpm, 0, 1.0);
  }
  assert.ok(engine.rpm > spec.peakTorqueRpm);
});
