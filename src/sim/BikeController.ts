import {
  getEngineClass,
  getManufacturer,
  type BikeSetupConfig,
  type EngineClassSpec,
  type ManufacturerSpec,
  type WeatherId,
} from './catalog';
import { BikeEngine } from './BikeEngine';
import { Transmission } from './Transmission';
import { Suspension } from './Suspension';
import { evaluateTirePhysics } from './TirePhysics';
import { BikeDamage, type DamageState } from './BikeDamage';
import type { TrackSurface } from './TrackSurface';

export interface BikeInputFrame {
  throttle: number; // 0..1
  frontBrake: number; // 0..1
  rearBrake: number; // 0..1
  clutch: number; // 0..1
  steer: number; // -1..1 (left/right)
  riderLeanX: number; // -1..1 (whip/body lean)
  riderLeanY: number; // -1..1 (fore/aft weight transfer)
  shiftUpJustPressed: boolean;
  shiftDownJustPressed: boolean;
  resetJustPressed: boolean;
}

export interface BikeTelemetrySnapshot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speedMs: number;
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number;
  throttle: number;
  frontBrake: number;
  rearBrake: number;
  clutch: number;
  frontWheelSpin: number;
  rearWheelSpin: number;
  frontCompressionNorm: number;
  rearCompressionNorm: number;
  airborne: boolean;
  airTimeSec: number;
  wheelieAngleDeg: number;
  whipAngleDeg: number;
  roostIntensity: number;
  surface: string;
  isInBerm: boolean;
  crashed: boolean;
  crashTimer: number;
  steerAngle: number;
  riderLeanX: number;
  riderLeanY: number;
  nearestSNorm: number;
  damage: DamageState;
  topSpeedKmh: number;
  avgWheelSpin: number;
}

export class BikeController {
  public x = 0;
  public y = 0;
  public z = 0;
  public vx = 0;
  public vy = 0;
  public vz = 0;
  public yaw = 0;
  public pitch = 0; // positive = nose up (wheelie)
  public roll = 0; // positive = lean right
  public whipYawOffset = 0;
  public steerAngle = 0;
  public frontWheelRot = 0;
  public rearWheelRot = 0;

  public airborne = false;
  public airTimeSec = 0;
  public crashed = false;
  public crashTimer = 0;
  public roostIntensity = 0;
  public currentSurface = 'loam';
  public isInBerm = false;
  public nearestSNorm = 0;

  public topSpeedKmh = 0;
  private spinSamples = 0;
  private spinAccum = 0;

  private setup: BikeSetupConfig;
  private brand: ManufacturerSpec;
  private engineSpec: EngineClassSpec;
  public engine: BikeEngine;
  public transmission: Transmission;
  public frontSuspension: Suspension;
  public rearSuspension: Suspension;
  public damage: BikeDamage;

  private frontCompressionNorm = 0.15;
  private rearCompressionNorm = 0.15;
  private lastRiderLeanX = 0;
  private lastRiderLeanY = 0;

  constructor(setup: BikeSetupConfig) {
    this.setup = setup;
    this.brand = getManufacturer(setup.brandId);
    this.engineSpec = getEngineClass(setup.engineClass);
    this.engine = new BikeEngine(this.engineSpec);
    this.transmission = new Transmission(this.engineSpec, setup.sprocketRatio);
    this.frontSuspension = new Suspension({
      maxTravelM: 0.31,
      baseSpringK: 4200,
      baseDamperC: 360,
      springRateMult: setup.forkSpringRate,
      compressionMult: setup.compressionDamping,
      reboundMult: setup.reboundDamping,
    });
    this.rearSuspension = new Suspension({
      maxTravelM: 0.3,
      baseSpringK: 4600,
      baseDamperC: 390,
      springRateMult: setup.shockSpringRate,
      compressionMult: setup.compressionDamping,
      reboundMult: setup.reboundDamping,
    });
    this.damage = new BikeDamage();
  }

  public applySetup(setup: BikeSetupConfig): void {
    this.setup = setup;
    this.brand = getManufacturer(setup.brandId);
    this.engineSpec = getEngineClass(setup.engineClass);
    this.engine.setSpec(this.engineSpec);
    this.transmission.setSpec(this.engineSpec, setup.sprocketRatio);
    this.frontSuspension.updateTuning(
      setup.forkSpringRate,
      setup.compressionDamping,
      setup.reboundDamping,
    );
    this.rearSuspension.updateTuning(
      setup.shockSpringRate,
      setup.compressionDamping,
      setup.reboundDamping,
    );
  }

  public spawnAt(x: number, y: number, z: number, yaw: number): void {
    this.x = x;
    this.y = y + 0.05;
    this.z = z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = yaw;
    this.pitch = 0;
    this.roll = 0;
    this.whipYawOffset = 0;
    this.steerAngle = 0;
    this.airborne = false;
    this.airTimeSec = 0;
    this.crashed = false;
    this.crashTimer = 0;
    this.roostIntensity = 0;
    this.engine.rpm = this.engineSpec.idleRpm;
    this.transmission.gear = 1;
    this.topSpeedKmh = 0;
    this.spinSamples = 0;
    this.spinAccum = 0;
    this.damage.reset();
  }

  public resetToTrack(surface: TrackSurface): void {
    const sample = surface.getSampleAtS(this.nearestSNorm);
    this.x = sample.x;
    this.y = sample.y + 0.15;
    this.z = sample.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = Math.atan2(sample.tx, sample.tz);
    this.pitch = 0;
    this.roll = 0;
    this.whipYawOffset = 0;
    this.steerAngle = 0;
    this.airborne = false;
    this.airTimeSec = 0;
    this.crashed = false;
    this.crashTimer = 0;
    this.roostIntensity = 0;
    this.transmission.gear = 1;
  }

  public step(
    dt: number,
    input: BikeInputFrame,
    track: TrackSurface,
    weather: WeatherId,
    options: { autoClutch: boolean; autoShift: boolean; gateDropped: boolean },
  ): BikeTelemetrySnapshot {
    if (input.resetJustPressed) {
      this.resetToTrack(track);
    }

    if (this.crashed) {
      this.crashTimer -= dt;
      this.vx *= Math.exp(-3.5 * dt);
      this.vz *= Math.exp(-3.5 * dt);
      this.vy -= 9.81 * dt;
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.y += this.vy * dt;
      const g = track.getTerrainHeightAndNormal(this.x, this.z);
      if (this.y < g.height) {
        this.y = g.height;
        this.vy = 0;
      }
      if (this.crashTimer <= 0) {
        this.resetToTrack(track);
      }
      return this.getTelemetry(input);
    }

    if (input.shiftUpJustPressed) this.transmission.shiftUp();
    if (input.shiftDownJustPressed) this.transmission.shiftDown();

    const dmg = this.damage.getState();
    const totalMass = this.engineSpec.massKg + 74; // bike + rider kg

    // Forward & right vectors in XZ
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const forwardSpeed = this.vx * fwdX + this.vz * fwdZ;
    const lateralSpeed = this.vx * rightX + this.vz * rightZ;
    const speedMs = Math.hypot(this.vx, this.vz);
    const speedKmh = speedMs * 3.6;
    if (speedKmh > this.topSpeedKmh) this.topSpeedKmh = speedKmh;

    // Auto clutch / auto shift assist
    let effectiveClutch = input.clutch;
    if (options.autoClutch && forwardSpeed < 3.5 && input.throttle > 0.25) {
      effectiveClutch = Math.max(effectiveClutch, 0.35);
    }
    if (options.autoShift && options.gateDropped) {
      this.transmission.autoShiftIfNeeded(this.engine.rpm, forwardSpeed);
    }

    const wheelDrivenRpm = this.transmission.computeWheelDrivenEngineRpm(forwardSpeed);
    const clutchEngagement = this.transmission.gear === 0 ? 0 : Math.max(0, 1 - effectiveClutch);

    const throttle = options.gateDropped ? input.throttle : input.throttle * 0.7; // allow gate revving!
    const engineState = this.engine.step(
      dt,
      throttle,
      wheelDrivenRpm,
      this.airborne ? 0.15 : clutchEngagement,
      dmg.engineHealth,
    );

    if (!options.gateDropped) {
      // Holding on starting gate
      this.vx = 0;
      this.vz = 0;
      const q = track.getTerrainHeightAndNormal(this.x, this.z);
      this.y = q.height;
      this.currentSurface = q.surface;
      this.nearestSNorm = q.nearestSNorm;
      return this.getTelemetry(input);
    }

    // Independent front & rear wheel terrain probes (wheelbase ~1.46m)
    const halfBase = 0.73;
    const frontProbe = track.getTerrainHeightAndNormal(
      this.x + fwdX * halfBase,
      this.z + fwdZ * halfBase,
    );
    const rearProbe = track.getTerrainHeightAndNormal(
      this.x - fwdX * halfBase,
      this.z - fwdZ * halfBase,
    );
    const centerProbe = track.getTerrainHeightAndNormal(this.x, this.z);

    this.currentSurface = centerProbe.surface;
    this.isInBerm = centerProbe.isInBerm;
    this.nearestSNorm = centerProbe.nearestSNorm;

    const wheelieLift = Math.max(0, this.pitch) * 0.85;
    const avgGroundY = (frontProbe.height + rearProbe.height) * 0.5;

    // Gravity integration
    this.vy -= 9.81 * dt;
    this.y += this.vy * dt;

    const wasAirborne = this.airborne;
    const groundClearance = this.y - avgGroundY;
    this.airborne = groundClearance > 0.18;

    if (this.airborne) {
      this.airTimeSec += dt;
      this.roostIntensity = 0;
      this.frontCompressionNorm += (0.04 - this.frontCompressionNorm) * Math.min(1, dt * 8);
      this.rearCompressionNorm += (0.04 - this.rearCompressionNorm) * Math.min(1, dt * 8);

      // Airborne bike rotation: scrub, whip, pitch control
      const pitchControl = -input.riderLeanY * 2.1 + (input.throttle * 0.65 - input.rearBrake * 1.15);
      this.pitch = Math.max(-0.85, Math.min(0.85, this.pitch + pitchControl * dt));

      const whipTarget = input.riderLeanX * 0.68 + input.steer * 0.35;
      this.whipYawOffset += (whipTarget - this.whipYawOffset) * Math.min(1, dt * 4.5);
      this.roll += (input.steer * 0.65 - this.roll) * Math.min(1, dt * 3.8);

      // Gentle air drag
      this.vx *= Math.exp(-0.08 * dt);
      this.vz *= Math.exp(-0.08 * dt);
    } else {
      // Landed or riding on dirt
      const impactVel = -this.vy;
      if (wasAirborne && impactVel > 2.5) {
        const landingSlopePitch = Math.atan2(frontProbe.height - rearProbe.height, halfBase * 2);
        const pitchMismatch = Math.abs(this.pitch - landingSlopePitch);
        const whipMismatch = Math.abs(this.whipYawOffset);

        const targetComp = Math.min(0.31, impactVel * 0.032 * (1 + pitchMismatch));
        const frontState = this.frontSuspension.step(dt, targetComp);
        const rearState = this.rearSuspension.step(dt, targetComp * 0.95);
        this.frontCompressionNorm = frontState.compressionNorm;
        this.rearCompressionNorm = rearState.compressionNorm;

        if (frontState.bottomedOut || rearState.bottomedOut) {
          this.damage.applyBottomOut(impactVel);
        }

        // Severe crooked or nose-dive landing triggers crash ragdoll!
        if ((whipMismatch > 0.56 || pitchMismatch > 0.68) && impactVel > 5.5) {
          this.crashed = true;
          this.crashTimer = 1.6;
          this.damage.applyCrashImpact(Math.min(1, impactVel / 14));
          return this.getTelemetry(input);
        }
      }

      this.airTimeSec = 0;
      this.y = avgGroundY;

      // Project vertical velocity along terrain slope so jumps launch smoothly!
      const slopeAngle = Math.atan2(frontProbe.height - rearProbe.height, halfBase * 2);
      const slopeVy = Math.sin(slopeAngle) * Math.max(0, forwardSpeed);
      if (slopeVy > this.vy) {
        this.vy = slopeVy;
      } else if (this.vy < 0) {
        this.vy = 0;
      }

      // Compute suspension normal load from bike weight + bumps
      const terrainBump = Math.abs(frontProbe.height - rearProbe.height) * 0.25;
      const frontTargetComp = Math.min(0.3, 0.06 + input.frontBrake * 0.14 + terrainBump * 0.5 - Math.max(0, this.pitch) * 0.08);
      const rearTargetComp = Math.min(0.3, 0.07 + input.throttle * 0.12 + terrainBump * 0.5);

      const fSusp = this.frontSuspension.step(dt, Math.max(0.02, frontTargetComp));
      const rSusp = this.rearSuspension.step(dt, Math.max(0.02, rearTargetComp));
      this.frontCompressionNorm = fSusp.compressionNorm;
      this.rearCompressionNorm = rSusp.compressionNorm;

      // Wheelie pitch balance (only when rear tire pushes hard & rider leans back)
      const wheelieDrive =
        Math.max(0, engineState.torqueNm) *
        this.engineSpec.wheelieBias *
        input.throttle *
        (1 - input.riderLeanY * 0.45) *
        0.008;
      const targetPitch = Math.max(
        -0.12,
        Math.min(0.62, slopeAngle + wheelieDrive - input.frontBrake * 0.14 - input.rearBrake * 0.22),
      );
      this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 8.5);
      this.whipYawOffset += (0 - this.whipYawOffset) * Math.min(1, dt * 9.0);

      // Tire physics evaluation
      const wheelTorque = this.transmission.computeRearWheelTorque(
        engineState.torqueNm,
        effectiveClutch,
      );
      const normalLoadN = totalMass * 9.81;
      const slipAngle = Math.atan2(lateralSpeed, Math.max(1, Math.abs(forwardSpeed)));

      const tire = evaluateTirePhysics(
        centerProbe.surface,
        this.setup.tireCompound,
        weather,
        wheelTorque,
        normalLoadN,
        forwardSpeed,
        slipAngle,
        centerProbe.isInBerm,
      );

      this.roostIntensity = tire.roostIntensity;
      this.spinAccum += tire.slipRatio;
      this.spinSamples += 1;

      // Deform track ruts when spinning or carving hard
      if (speedMs > 2.5 && centerProbe.surface !== 'grass') {
        track.deformRut(this.x, this.z, (0.004 + tire.slipRatio * 0.014) * dt * 20);
      }

      // Drive force & braking force
      const maxTractionForce = normalLoadN * tire.longitudinalGrip;
      const rawDriveForce = wheelTorque / this.engineSpec.wheelRadiusM;
      const driveForce = Math.max(-maxTractionForce * 0.6, Math.min(maxTractionForce, rawDriveForce));

      const brakeForce =
        (input.frontBrake * (1 - wheelieLift * 0.5) * 980 + input.rearBrake * 720) *
        tire.longitudinalGrip;

      const aeroDrag = 0.34 * forwardSpeed * Math.abs(forwardSpeed);
      const rollingDrag = tire.rollingResistance * normalLoadN * Math.sign(forwardSpeed || 1);

      let netLongForce = driveForce - aeroDrag;
      if (Math.abs(forwardSpeed) > 0.25) {
        netLongForce -= (brakeForce + Math.abs(rollingDrag)) * Math.sign(forwardSpeed);
      } else if (brakeForce > Math.abs(driveForce)) {
        netLongForce = 0;
        this.vx *= 0.85;
        this.vz *= 0.85;
      }

      const longAccel = netLongForce / totalMass;
      const nextFwdSpeed = forwardSpeed + longAccel * dt;

      // Steering, counter-steer & lateral lean grip
      const speedTurnScale = Math.min(1, speedMs / 5.5) * (1 / (1 + speedMs * 0.03));
      const targetSteer = input.steer * 0.42 * this.brand.chassisAgility;
      this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 11);

      const yawRate = input.steer * (1.55 + 0.9 * this.brand.chassisAgility) * speedTurnScale * tire.lateralGrip;
      this.yaw += yawRate * dt;

      // Lean into turns (coupled with rider lean)
      const desiredRoll =
        Math.max(-0.78, Math.min(0.78, input.steer * Math.min(1, speedMs / 10) * 0.65 + input.riderLeanX * 0.2));
      this.roll += (desiredRoll - this.roll) * Math.min(1, dt * 7.5);

      // Lateral tire grip bleeds off sideways slide velocity
      const lateralGripDamp = Math.exp(-5.8 * tire.lateralGrip * this.brand.stabilityBias * dt);
      const nextLatSpeed = lateralSpeed * lateralGripDamp;

      // Reconstruct world XZ velocity along new yaw
      const newFwdX = Math.sin(this.yaw);
      const newFwdZ = Math.cos(this.yaw);
      const newRightX = Math.cos(this.yaw);
      const newRightZ = -Math.sin(this.yaw);

      this.vx = newFwdX * nextFwdSpeed + newRightX * nextLatSpeed;
      this.vz = newFwdZ * nextFwdSpeed + newRightZ * nextLatSpeed;
    }

    // Advance position & spin wheels
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // Soft world boundary keep-in (225m radius)
    const distFromOrigin = Math.hypot(this.x, this.z);
    if (distFromOrigin > 225) {
      const scale = 225 / distFromOrigin;
      this.x *= scale;
      this.z *= scale;
      this.vx *= 0.6;
      this.vz *= 0.6;
    }

    const wheelSpinOmega = forwardSpeed / this.engineSpec.wheelRadiusM;
    this.frontWheelRot += wheelSpinOmega * (1 - input.frontBrake * 0.85) * dt;
    this.rearWheelRot +=
      (wheelSpinOmega + this.roostIntensity * 14 * input.throttle) * (1 - input.rearBrake * 0.9) * dt;

    this.lastRiderLeanX = input.riderLeanX;
    this.lastRiderLeanY = input.riderLeanY;

    return this.getTelemetry(input);
  }

  public getTelemetry(input?: BikeInputFrame): BikeTelemetrySnapshot {
    const speedMs = Math.hypot(this.vx, this.vz);
    return {
      x: this.x,
      y: this.y,
      z: this.z,
      yaw: this.yaw,
      pitch: this.pitch,
      roll: this.roll,
      speedMs,
      speedKmh: speedMs * 3.6,
      rpm: this.engine.rpm,
      redlineRpm: this.engineSpec.redlineRpm,
      gear: this.transmission.gear,
      throttle: input?.throttle ?? 0,
      frontBrake: input?.frontBrake ?? 0,
      rearBrake: input?.rearBrake ?? 0,
      clutch: input?.clutch ?? 0,
      frontWheelSpin: this.frontWheelRot,
      rearWheelSpin: this.rearWheelRot,
      frontCompressionNorm: this.frontCompressionNorm,
      rearCompressionNorm: this.rearCompressionNorm,
      airborne: this.airborne,
      airTimeSec: this.airTimeSec,
      wheelieAngleDeg: (this.pitch * 180) / Math.PI,
      whipAngleDeg: (this.whipYawOffset * 180) / Math.PI,
      roostIntensity: this.roostIntensity,
      surface: this.currentSurface,
      isInBerm: this.isInBerm,
      crashed: this.crashed,
      crashTimer: this.crashTimer,
      steerAngle: this.steerAngle,
      riderLeanX: this.lastRiderLeanX,
      riderLeanY: this.lastRiderLeanY,
      nearestSNorm: this.nearestSNorm,
      damage: this.damage.getState(),
      topSpeedKmh: this.topSpeedKmh,
      avgWheelSpin: this.spinSamples > 0 ? this.spinAccum / this.spinSamples : 0,
    };
  }
}
