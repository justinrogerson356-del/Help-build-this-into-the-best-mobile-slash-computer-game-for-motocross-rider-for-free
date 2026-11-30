import type { SoilType, TrackSpec } from './catalog';

export interface TrackSample {
  x: number;
  z: number;
  y: number;
  tx: number;
  tz: number;
  nx: number; // right normal in XZ
  nz: number;
  sNorm: number;
  curvature: number;
}

export interface TerrainQuery {
  height: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  surface: SoilType | 'grass';
  distFromCenter: number;
  nearestSNorm: number;
  isInBerm: boolean;
  rutDepth: number;
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export class TrackSurface {
  public readonly samples: TrackSample[] = [];
  public readonly totalSamples = 360;
  private readonly rutGridSize = 128;
  private readonly worldHalfExtent = 240;
  private readonly rutGrid: Float32Array;

  constructor(public track: TrackSpec) {
    this.rutGrid = new Float32Array(this.rutGridSize * this.rutGridSize);
    this.buildSamples(track);
  }

  public setTrack(track: TrackSpec): void {
    this.track = track;
    this.rutGrid.fill(0);
    this.buildSamples(track);
  }

  private evalFeatureHeight(sNorm: number): number {
    let h = 0;
    // Macro rolling hill elevation
    h += Math.sin(sNorm * Math.PI * 2) * (this.track.elevationGainM * 0.14);
    h += Math.cos(sNorm * Math.PI * 4 + 0.6) * (this.track.elevationGainM * 0.08);

    for (const feat of this.track.features) {
      let ds = sNorm - feat.sNorm;
      if (ds > 0.5) ds -= 1;
      if (ds < -0.5) ds += 1;

      const halfLen = feat.lengthNorm * 0.5;
      if (Math.abs(ds) < halfLen) {
        const u = (ds + halfLen) / feat.lengthNorm; // 0..1
        if (feat.type === 'tabletop') {
          const ramp = u < 0.25 ? u / 0.25 : u > 0.75 ? (1 - u) / 0.25 : 1;
          h += feat.heightM * Math.sin((ramp * Math.PI) / 2);
        } else if (feat.type === 'double') {
          // Two steep peaks with a gap valley
          const lip1 = Math.exp(-Math.pow((u - 0.22) / 0.11, 2)) * feat.heightM;
          const lip2 = Math.exp(-Math.pow((u - 0.78) / 0.11, 2)) * (feat.heightM * 0.92);
          h += lip1 + lip2;
        } else if (feat.type === 'stepup') {
          const ramp = Math.sin(u * Math.PI);
          h += feat.heightM * Math.pow(ramp, 0.8);
        } else if (feat.type === 'whoops') {
          const envelope = Math.sin(u * Math.PI);
          const waves = Math.pow(Math.sin(u * Math.PI * 6), 2);
          h += feat.heightM * 0.42 * envelope * waves;
        } else if (feat.type === 'berm_hill') {
          h += feat.heightM * Math.sin(u * Math.PI);
        }
      }
    }
    return h;
  }

  private buildSamples(track: TrackSpec): void {
    this.samples.length = 0;
    const pts = track.controlPoints;
    const n = pts.length;

    const rawXZ: Array<{ x: number; z: number; sNorm: number }> = [];
    for (let i = 0; i < this.totalSamples; i++) {
      const sNorm = i / this.totalSamples;
      const f = sNorm * n;
      const idx = Math.floor(f);
      const t = f - idx;

      const p0 = pts[(idx - 1 + n) % n];
      const p1 = pts[idx % n];
      const p2 = pts[(idx + 1) % n];
      const p3 = pts[(idx + 2) % n];

      const x = catmullRom(p0[0], p1[0], p2[0], p3[0], t);
      const z = catmullRom(p0[1], p1[1], p2[1], p3[1], t);
      rawXZ.push({ x, z, sNorm });
    }

    for (let i = 0; i < this.totalSamples; i++) {
      const prev = rawXZ[(i - 1 + this.totalSamples) % this.totalSamples];
      const curr = rawXZ[i];
      const next = rawXZ[(i + 1) % this.totalSamples];

      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      const tx = dx / len;
      const tz = dz / len;
      const nx = -tz;
      const nz = tx;

      // Signed curvature estimate
      const v1x = curr.x - prev.x;
      const v1z = curr.z - prev.z;
      const v2x = next.x - curr.x;
      const v2z = next.z - curr.z;
      const cross = v1x * v2z - v1z * v2x;
      const l1 = Math.hypot(v1x, v1z) || 1;
      const l2 = Math.hypot(v2x, v2z) || 1;
      const curvature = cross / (l1 * l2);

      this.samples.push({
        x: curr.x,
        z: curr.z,
        y: this.evalFeatureHeight(curr.sNorm),
        tx,
        tz,
        nx,
        nz,
        sNorm: curr.sNorm,
        curvature,
      });
    }
  }

  public getSampleAtS(sNorm: number): TrackSample {
    const wrapped = ((sNorm % 1) + 1) % 1;
    const idx = Math.floor(wrapped * this.totalSamples) % this.totalSamples;
    return this.samples[idx];
  }

  public getStartPose(): { x: number; y: number; z: number; yaw: number } {
    const s0 = this.samples[0];
    const yaw = Math.atan2(s0.tx, s0.tz);
    return { x: s0.x, y: s0.y, z: s0.z, yaw };
  }

  public deformRut(x: number, z: number, amount: number): void {
    const gx = Math.floor(((x + this.worldHalfExtent) / (this.worldHalfExtent * 2)) * this.rutGridSize);
    const gz = Math.floor(((z + this.worldHalfExtent) / (this.worldHalfExtent * 2)) * this.rutGridSize);
    if (gx >= 0 && gx < this.rutGridSize && gz >= 0 && gz < this.rutGridSize) {
      const idx = gz * this.rutGridSize + gx;
      this.rutGrid[idx] = Math.min(0.28, this.rutGrid[idx] + amount);
    }
  }

  private sampleRut(x: number, z: number): number {
    const gx = Math.floor(((x + this.worldHalfExtent) / (this.worldHalfExtent * 2)) * this.rutGridSize);
    const gz = Math.floor(((z + this.worldHalfExtent) / (this.worldHalfExtent * 2)) * this.rutGridSize);
    if (gx >= 0 && gx < this.rutGridSize && gz >= 0 && gz < this.rutGridSize) {
      return this.rutGrid[gz * this.rutGridSize + gx];
    }
    return 0;
  }

  public getRawHeightAt(x: number, z: number): {
    height: number;
    surface: SoilType | 'grass';
    distFromCenter: number;
    nearestSNorm: number;
    isInBerm: boolean;
    rutDepth: number;
  } {
    let bestDistSq = Infinity;
    let bestIdx = 0;

    // Coarse step then local refine for speed
    for (let i = 0; i < this.totalSamples; i += 4) {
      const s = this.samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }

    let fineIdx = bestIdx;
    for (let offset = -5; offset <= 5; offset++) {
      const idx = (bestIdx + offset + this.totalSamples) % this.totalSamples;
      const s = this.samples[idx];
      const dx = x - s.x;
      const dz = z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        fineIdx = idx;
      }
    }

    const sCurr = this.samples[fineIdx];
    const sNext = this.samples[(fineIdx + 1) % this.totalSamples];

    // Project onto segment sCurr -> sNext
    const segX = sNext.x - sCurr.x;
    const segZ = sNext.z - sCurr.z;
    const segLenSq = segX * segX + segZ * segZ || 1;
    const t = Math.max(0, Math.min(1, ((x - sCurr.x) * segX + (z - sCurr.z) * segZ) / segLenSq));

    const cx = sCurr.x + segX * t;
    const cz = sCurr.z + segZ * t;
    const cy = sCurr.y + (sNext.y - sCurr.y) * t;
    const nx = sCurr.nx + (sNext.nx - sCurr.nx) * t;
    const nz = sCurr.nz + (sNext.nz - sCurr.nz) * t;
    const curv = sCurr.curvature + (sNext.curvature - sCurr.curvature) * t;

    const lateralOffset = (x - cx) * nx + (z - cz) * nz;
    const dist = Math.abs(lateralOffset);
    const halfW = this.track.trackWidthM * 0.5;

    // Natural off-track rolling countryside hills
    const ambientTerrain =
      Math.sin(x * 0.025) * Math.cos(z * 0.025) * 1.4 +
      Math.sin((x + z) * 0.012) * 0.9;

    const rutDepth = dist < halfW ? this.sampleRut(x, z) : 0;

    // Berm bank on outer edges of corners
    const turnSide = Math.sign(curv);
    const turnStrength = Math.min(1, Math.abs(curv) * 6.5);
    let bermLift = 0;
    let isInBerm = false;
    if (dist > halfW * 0.55 && dist <= halfW * 1.18) {
      const edgeU = (dist - halfW * 0.55) / (halfW * 0.63);
      const outerMatch = lateralOffset * turnSide < 0 ? 1.0 : 0.45;
      bermLift = Math.sin(edgeU * Math.PI) * (0.6 + 1.45 * turnStrength) * outerMatch;
      if (bermLift > 0.45 && outerMatch > 0.8) {
        isInBerm = true;
      }
    }

    if (dist <= halfW * 1.15) {
      const trackBlend = dist <= halfW * 0.9 ? 1 : 1 - (dist - halfW * 0.9) / (halfW * 0.25);
      const h =
        cy * trackBlend +
        ambientTerrain * (1 - trackBlend) +
        bermLift -
        rutDepth;

      return {
        height: h,
        surface: dist <= halfW * 1.02 ? this.track.soilType : 'grass',
        distFromCenter: dist,
        nearestSNorm: (fineIdx + t) / this.totalSamples,
        isInBerm,
        rutDepth,
      };
    }

    // Smoothly rise into off-track hillside
    const outerFade = Math.min(1, (dist - halfW * 1.15) / 14);
    const h = cy * (1 - outerFade) + ambientTerrain * outerFade + outerFade * 0.4;
    return {
      height: h,
      surface: 'grass',
      distFromCenter: dist,
      nearestSNorm: (fineIdx + t) / this.totalSamples,
      isInBerm: false,
      rutDepth: 0,
    };
  }

  public getTerrainHeightAndNormal(x: number, z: number): TerrainQuery {
    const center = this.getRawHeightAt(x, z);
    const eps = 0.45;
    const hL = this.getRawHeightAt(x - eps, z).height;
    const hR = this.getRawHeightAt(x + eps, z).height;
    const hD = this.getRawHeightAt(x, z - eps).height;
    const hU = this.getRawHeightAt(x, z + eps).height;

    const nx = hL - hR;
    const ny = 2 * eps;
    const nz = hD - hU;
    const invLen = 1 / (Math.hypot(nx, ny, nz) || 1);

    return {
      height: center.height,
      normalX: nx * invLen,
      normalY: ny * invLen,
      normalZ: nz * invLen,
      surface: center.surface,
      distFromCenter: center.distFromCenter,
      nearestSNorm: center.nearestSNorm,
      isInBerm: center.isInBerm,
      rutDepth: center.rutDepth,
    };
  }
}
