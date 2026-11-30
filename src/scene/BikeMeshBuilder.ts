import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  getEngineClass,
  getManufacturer,
  type BikeSetupConfig,
  type RiderGearConfig,
} from '../sim/catalog';
import {
  createCarbonTexture,
  createContactShadowTexture,
  createMetalBrushedTextures,
  createNumberPlateTexture,
  createRiderJerseyTexture,
  createSeatGripperTextures,
  createShroudGraphicsTexture,
  createTireTreadTexture,
  createWaveRotorAlphaTexture,
} from './ProceduralTextures';

export type GraphicsKit = BikeSetupConfig['graphicsKit'];

export interface BuiltBikeRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  frontAssembly: THREE.Group;
  frontWheelGroup: THREE.Group;
  rearSwingarmGroup: THREE.Group;
  rearWheelGroup: THREE.Group;
  riderGroup: THREE.Group;
  riderTorsoGroup: THREE.Group;
  riderHeadGroup: THREE.Group;
  contactShadow: THREE.Mesh;
  materials: {
    plastics: THREE.MeshStandardMaterial;
    secondary: THREE.MeshStandardMaterial;
    frame: THREE.MeshStandardMaterial;
    seat: THREE.MeshStandardMaterial;
    rim: THREE.MeshStandardMaterial;
    forkTube: THREE.MeshStandardMaterial;
    handlebar: THREE.MeshStandardMaterial;
    exhaust: THREE.MeshStandardMaterial;
    plate: THREE.MeshStandardMaterial;
    helmet: THREE.MeshStandardMaterial;
    goggleLens: THREE.MeshPhysicalMaterial;
    jersey: THREE.MeshStandardMaterial;
    pants: THREE.MeshStandardMaterial;
    boots: THREE.MeshStandardMaterial;
    gloves: THREE.MeshStandardMaterial;
  };
  firstPersonAnchor: THREE.Object3D;
  dispose: () => void;
}

function safeMergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geos.map((g) => {
    const nonIdx = g.index ? g.toNonIndexed() : g.clone();
    if (!nonIdx.attributes.normal) {
      nonIdx.computeVertexNormals();
    }
    if (!nonIdx.attributes.uv) {
      const count = nonIdx.attributes.position.count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Keep only position, normal, uv so attributes match identically
    for (const key of Object.keys(nonIdx.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        nonIdx.deleteAttribute(key);
      }
    }
    return nonIdx;
  });
  const merged = mergeGeometries(normalized, false);
  for (const n of normalized) n.dispose();
  for (const g of geos) g.dispose();
  return merged ?? new THREE.BufferGeometry();
}

function normalizePlanarUVs(
  geo: THREE.BufferGeometry,
  uAxis: 'x' | 'y' | 'z',
  vAxis: 'x' | 'y' | 'z',
  flipU = false,
): void {
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const getCoord = (idx: number, ax: 'x' | 'y' | 'z') =>
    ax === 'x' ? pos.getX(idx) : ax === 'y' ? pos.getY(idx) : pos.getZ(idx);
  const uMin = bb.min[uAxis];
  const uSpan = Math.max(1e-4, bb.max[uAxis] - uMin);
  const vMin = bb.min[vAxis];
  const vSpan = Math.max(1e-4, bb.max[vAxis] - vMin);

  for (let i = 0; i < pos.count; i++) {
    let u = (getCoord(i, uAxis) - uMin) / uSpan;
    if (flipU) u = 1 - u;
    const v = (getCoord(i, vAxis) - vMin) / vSpan;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

function mirrorPointsX(pts: THREE.Vector3[]): THREE.Vector3[] {
  return pts.map((p) => new THREE.Vector3(-p.x, p.y, p.z));
}

/**
 * Builds a cambered, gull-wing motocross fender or visor lofted along a spline curve.
 */
function buildCurvedFenderGeo(
  points: THREE.Vector3[],
  widthFn: (t: number) => number,
  archFn: (t: number) => number,
  thicknessFn: (t: number) => number,
  uSegs = 16,
  vSegs = 8,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const cols = vSegs + 1;
  const rows = uSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3(1, 0, 0);
  const up = new THREE.Vector3();

  // Top surface vertices [0 .. rows*cols - 1]
  // Bottom surface vertices [rows*cols .. 2*rows*cols - 1]
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i <= uSegs; i++) {
      const t = i / uSegs;
      const center = curve.getPointAt(t);
      curve.getTangentAt(t, tangent).normalize();
      up.crossVectors(tangent, side).normalize();
      if (up.y < 0) up.negate();

      const halfW = widthFn(t) * 0.5;
      const arch = archFn(t);
      const thick = thicknessFn(t);

      for (let j = 0; j <= vSegs; j++) {
        const sNorm = (j / vSegs) * 2 - 1; // -1 .. +1
        const x = sNorm * halfW;
        // Gull-wing / cambered arch: highest at center, curving gently downward at sides
        const camber = (1 - sNorm * sNorm) * arch;
        const edgeBevel = Math.pow(Math.abs(sNorm), 3) * thick * 0.45;
        const yOff = layer === 0 ? camber - edgeBevel : camber - thick + edgeBevel * 0.6;

        const vx = center.x + x;
        const vy = center.y + up.y * yOff;
        const vz = center.z + up.z * yOff;
        positions.push(vx, vy, vz);
        uvs.push(j / vSegs, t);
      }
    }
  }

  const offset = rows * cols;
  // Top triangles
  for (let i = 0; i < uSegs; i++) {
    for (let j = 0; j < vSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, b, d, b, c, d);

      // Bottom triangles (flipped winding)
      const ba = offset + a;
      const bb = offset + b;
      const bc = offset + c;
      const bd = offset + d;
      indices.push(ba, bd, bb, bb, bd, bc);
    }
  }

  // Side walls stitching top and bottom layers
  for (let i = 0; i < uSegs; i++) {
    // Left edge (j = 0)
    const tl0 = i * cols;
    const tl1 = (i + 1) * cols;
    const bl0 = offset + tl0;
    const bl1 = offset + tl1;
    indices.push(tl0, bl0, tl1, tl1, bl0, bl1);

    // Right edge (j = vSegs)
    const tr0 = i * cols + vSegs;
    const tr1 = (i + 1) * cols + vSegs;
    const br0 = offset + tr0;
    const br1 = offset + tr1;
    indices.push(tr0, tr1, br0, tr1, br1, br0);
  }

  // Front & rear end caps
  for (let j = 0; j < vSegs; j++) {
    indices.push(j, j + 1, offset + j, j + 1, offset + j + 1, offset + j);
    const r = uSegs * cols;
    indices.push(r + j, offset + r + j, r + j + 1, r + j + 1, offset + r + j, offset + r + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a variable-radius lofted pipe (used for hydroformed 2T expansion chambers & 4T megabomb headers).
 */
function buildLoftedPipeGeo(
  points: THREE.Vector3[],
  radiusFn: (t: number) => number,
  tubularSegs = 28,
  radialSegs = 12,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, P);
    N.copy(frames.normals[i]);
    B.copy(frames.binormals[i]);
    const r = radiusFn(t);

    for (let j = 0; j <= radialSegs; j++) {
      const v = (j / radialSegs) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      const vx = P.x + r * (cos * N.x + sin * B.x);
      const vy = P.y + r * (cos * N.y + sin * B.y);
      const vz = P.z + r * (cos * N.z + sin * B.z);
      positions.push(vx, vy, vz);
      uvs.push(t * 4, j / radialSegs);
    }
  }

  const cols = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

class HelicalSpringCurve extends THREE.Curve<THREE.Vector3> {
  private radius: number;
  private height: number;
  private turns: number;

  constructor(radius: number, height: number, turns: number) {
    super();
    this.radius = radius;
    this.height = height;
    this.turns = turns;
  }

  override getPoint(t: number, optionalTarget = new THREE.Vector3()): THREE.Vector3 {
    const angle = t * Math.PI * 2 * this.turns;
    const x = Math.cos(angle) * this.radius;
    const z = Math.sin(angle) * this.radius;
    const y = (t - 0.5) * this.height;
    return optionalTarget.set(x, y, z);
  }
}

function buildToothedSprocketGeo(outerR: number, teeth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const rootR = outerR - 0.014;
  const steps = teeth * 2;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = i % 2 === 0 ? outerR : rootR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }

  // Weight-saving lightening holes
  for (let h = 0; h < 6; h++) {
    const a = (h / 6) * Math.PI * 2;
    const hole = new THREE.Path();
    hole.absarc(Math.cos(a) * (outerR * 0.62), Math.sin(a) * (outerR * 0.62), outerR * 0.14, 0, Math.PI * 2, false);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.0012,
    bevelSegments: 1,
  });
  geo.center();
  geo.rotateY(Math.PI / 2);
  return geo;
}

function buildSpokedWheel(
  radius: number,
  tireWidth: number,
  rimMat: THREE.Material,
  tireMat: THREE.Material,
  metalMat: THREE.Material,
  brakeRotorMat: THREE.Material,
  includeSprocket: boolean,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Group {
  const wheel = new THREE.Group();
  const carcassMidR = radius - 0.048;
  const rimR = radius - 0.105;

  // 1. Contoured MX Tire Carcass via LatheGeometry (rounded shoulders & sidewall taper)
  const hw = tireWidth * 0.5;
  const tireProfile: THREE.Vector2[] = [
    new THREE.Vector2(rimR + 0.006, -hw * 0.84),
    new THREE.Vector2(rimR + 0.032, -hw * 1.02),
    new THREE.Vector2(carcassMidR + 0.014, -hw * 0.92),
    new THREE.Vector2(carcassMidR + 0.036, -hw * 0.42),
    new THREE.Vector2(carcassMidR + 0.04, 0),
    new THREE.Vector2(carcassMidR + 0.036, hw * 0.42),
    new THREE.Vector2(carcassMidR + 0.014, hw * 0.92),
    new THREE.Vector2(rimR + 0.032, hw * 1.02),
    new THREE.Vector2(rimR + 0.006, hw * 0.84),
  ];
  const carcassGeo = track(new THREE.LatheGeometry(tireProfile, 30));
  carcassGeo.rotateZ(Math.PI / 2);
  const carcass = new THREE.Mesh(carcassGeo, tireMat);
  carcass.castShadow = true;
  wheel.add(carcass);

  // 2. Molded 3D Knobby Tread Lugs (merged into 1 fast draw call!)
  const knobGeos: THREE.BufferGeometry[] = [];
  const knobStations = 26;
  const lugW = tireWidth * 0.34;
  const sideLugW = tireWidth * 0.24;
  const knobR = carcassMidR + 0.043;
  const sideKnobR = carcassMidR + 0.033;

  for (let i = 0; i < knobStations; i++) {
    const a = (i / knobStations) * Math.PI * 2;
    const alt = i % 2 === 0 ? 1 : -1;

    // Center paddle lug
    const cLug = new THREE.BoxGeometry(lugW, 0.016, 0.026);
    cLug.translate(alt * hw * 0.14, knobR, 0);
    cLug.rotateX(a);
    knobGeos.push(cLug);

    // Shoulder side-biters
    for (const s of [-1, 1]) {
      const sLug = new THREE.BoxGeometry(sideLugW, 0.014, 0.024);
      sLug.rotateZ(s * -0.45);
      sLug.translate(s * hw * 0.72, sideKnobR, 0);
      sLug.rotateX(a + 0.12);
      knobGeos.push(sLug);
    }
  }
  const mergedKnobs = track(safeMergeGeometries(knobGeos));
  const knobsMesh = new THREE.Mesh(mergedKnobs, tireMat);
  knobsMesh.castShadow = true;
  wheel.add(knobsMesh);

  // 3. U-Channel Alloy Rim Hoop (LatheGeometry)
  const rw = hw * 0.76;
  const rimProfile: THREE.Vector2[] = [
    new THREE.Vector2(rimR - 0.014, -rw * 0.6),
    new THREE.Vector2(rimR + 0.01, -rw),
    new THREE.Vector2(rimR - 0.002, -rw * 0.7),
    new THREE.Vector2(rimR - 0.016, 0),
    new THREE.Vector2(rimR - 0.002, rw * 0.7),
    new THREE.Vector2(rimR + 0.01, rw),
    new THREE.Vector2(rimR - 0.014, rw * 0.6),
    new THREE.Vector2(rimR - 0.018, 0),
    new THREE.Vector2(rimR - 0.014, -rw * 0.6),
  ];
  const rimGeo = track(new THREE.LatheGeometry(rimProfile, 28));
  rimGeo.rotateZ(Math.PI / 2);
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  wheel.add(rimMesh);

  // 4. CNC Billet Hub with Dual Spoke Flanges (LatheGeometry)
  const hubProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.016, -0.068),
    new THREE.Vector2(0.056, -0.064),
    new THREE.Vector2(0.062, -0.048),
    new THREE.Vector2(0.036, -0.036),
    new THREE.Vector2(0.034, 0.036),
    new THREE.Vector2(0.062, 0.048),
    new THREE.Vector2(0.056, 0.064),
    new THREE.Vector2(0.016, 0.068),
  ];
  const hubGeo = track(new THREE.LatheGeometry(hubProfile, 18));
  hubGeo.rotateZ(Math.PI / 2);
  const hubMesh = new THREE.Mesh(hubGeo, metalMat);
  wheel.add(hubMesh);

  // 5. 28 Tangential Cross-Laced Spokes (merged into 1 single BufferGeometry)
  const spokeGeos: THREE.BufferGeometry[] = [];
  const spokeCount = 28;
  const pHub = new THREE.Vector3();
  const pRim = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const qAlign = new THREE.Quaternion();

  for (let i = 0; i < spokeCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const crossDir = (Math.floor(i / 2) % 2 === 0 ? 1 : -1) * 0.34;
    const rimAngle = (i / spokeCount) * Math.PI * 2;
    const hubAngle = rimAngle + crossDir;

    pHub.set(side * 0.046, Math.cos(hubAngle) * 0.052, Math.sin(hubAngle) * 0.052);
    pRim.set(side * 0.008, Math.cos(rimAngle) * (rimR - 0.014), Math.sin(rimAngle) * (rimR - 0.014));

    dir.subVectors(pRim, pHub);
    const len = dir.length();
    dir.normalize();
    mid.addVectors(pHub, pRim).multiplyScalar(0.5);
    qAlign.setFromUnitVectors(upAxis, dir);

    const sp = new THREE.CylinderGeometry(0.0026, 0.0026, len, 5);
    sp.applyQuaternion(qAlign);
    sp.translate(mid.x, mid.y, mid.z);
    spokeGeos.push(sp);
  }
  const mergedSpokes = track(safeMergeGeometries(spokeGeos));
  const spokesMesh = new THREE.Mesh(mergedSpokes, metalMat);
  wheel.add(spokesMesh);

  // 6. Petal Wave Brake Disc Rotor (alpha-cutout cooling vents + anodized carrier)
  const rotorR = includeSprocket ? 0.118 : 0.132;
  const rotorGeo = track(new THREE.CircleGeometry(rotorR, 28));
  rotorGeo.rotateY(Math.PI / 2);
  const rotorMesh = new THREE.Mesh(rotorGeo, brakeRotorMat);
  rotorMesh.position.x = 0.072;
  wheel.add(rotorMesh);

  const carrierGeo = track(new THREE.TorusGeometry(rotorR * 0.45, 0.007, 6, 20));
  carrierGeo.rotateY(Math.PI / 2);
  const carrier = new THREE.Mesh(carrierGeo, rimMat);
  carrier.position.x = 0.072;
  wheel.add(carrier);

  // 7. Toothed Rear Sprocket (34-tooth CNC machined gear)
  if (includeSprocket) {
    const sprockGeo = track(buildToothedSprocketGeo(0.146, 34));
    const sprock = new THREE.Mesh(sprockGeo, rimMat);
    sprock.position.x = -0.075;
    wheel.add(sprock);
  }

  return wheel;
}

export function buildMotocrossBikeRig(
  setup: BikeSetupConfig,
  gear: RiderGearConfig,
  maxAniso: number,
  isSoftwareGl: boolean,
): BuiltBikeRig {
  const brand = getManufacturer(setup.brandId);
  const engineSpec = getEngineClass(setup.engineClass);
  const scaleFactor = engineSpec.displacementCc <= 65 ? 0.78 : engineSpec.displacementCc <= 85 ? 0.88 : 1.0;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // High-detail procedural textures
  const tireBump = track(createTireTreadTexture(maxAniso));
  const carbonTex = track(createCarbonTexture(maxAniso));
  const { map: seatMap, bumpMap: seatBump } = createSeatGripperTextures(setup.seatColor, maxAniso);
  track(seatMap);
  track(seatBump);
  const { bumpMap: metalBump, roughnessMap: metalRough } = createMetalBrushedTextures(maxAniso);
  track(metalBump);
  track(metalRough);
  const waveRotorAlpha = track(createWaveRotorAlphaTexture(maxAniso));

  const shroudTex = track(
    createShroudGraphicsTexture(
      brand.name,
      gear.riderNumber,
      setup.plasticsColor,
      brand.secondaryColor,
      setup.graphicsKit,
      maxAniso,
    ),
  );
  const plateTex = track(
    createNumberPlateTexture(
      gear.riderNumber,
      setup.plasticsColor,
      brand.secondaryColor,
      setup.graphicsKit,
      maxAniso,
    ),
  );
  const jerseyTex = track(
    createRiderJerseyTexture(
      gear.jerseyColor,
      brand.secondaryColor,
      gear.riderNumber,
      gear.riderName,
      maxAniso,
    ),
  );
  const shadowTex = track(createContactShadowTexture());

  // Glossy clearcoated plastics (MeshPhysicalMaterial extends MeshStandardMaterial)
  const plastics = track(
    new THREE.MeshPhysicalMaterial({
      color: setup.plasticsColor,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.88,
      clearcoatRoughness: 0.12,
    }),
  );
  const shroudMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: shroudTex,
      roughness: 0.24,
      metalness: 0.06,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    }),
  );
  const secondary = track(
    new THREE.MeshPhysicalMaterial({
      color: brand.secondaryColor,
      roughness: 0.28,
      metalness: 0.12,
      clearcoat: 0.72,
      clearcoatRoughness: 0.18,
    }),
  );
  const frame = track(
    new THREE.MeshStandardMaterial({
      color: brand.frameColor,
      roughness: 0.34,
      metalness: 0.82,
      bumpMap: metalBump,
      bumpScale: 0.004,
      roughnessMap: metalRough,
    }),
  );
  const seat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: seatMap,
      bumpMap: seatBump,
      bumpScale: 0.015,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );
  const rim = track(
    new THREE.MeshStandardMaterial({
      color: setup.rimColor,
      roughness: 0.24,
      metalness: 0.86,
    }),
  );
  const forkTube = track(
    new THREE.MeshStandardMaterial({
      color: setup.suspensionColor,
      roughness: 0.18,
      metalness: 0.9,
    }),
  );
  const handlebar = track(
    new THREE.MeshStandardMaterial({
      color:
        setup.handlebarType === 'twinwall_gold'
          ? '#D97706'
          : setup.handlebarType === 'factory_silver'
            ? '#CBD5E1'
            : setup.handlebarType === 'anodized_orange'
              ? '#EA580C'
              : '#18181B',
      roughness: 0.24,
      metalness: 0.86,
    }),
  );
  const exhaust = track(
    new THREE.MeshStandardMaterial({
      color: setup.exhaustType === 'carbon_cap' ? '#52525b' : setup.exhaustType === 'titanium_pro' ? '#e2d5c4' : '#d4d4d8',
      roughness: setup.exhaustType === 'carbon_cap' ? 0.42 : 0.19,
      metalness: setup.exhaustType === 'carbon_cap' ? 0.38 : 0.92,
      map: setup.exhaustType === 'carbon_cap' ? carbonTex : null,
    }),
  );
  const carbonMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: carbonTex,
      roughness: 0.36,
      metalness: 0.25,
    }),
  );
  const plate = track(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: plateTex,
      roughness: 0.24,
      metalness: 0.05,
      clearcoat: 0.82,
      clearcoatRoughness: 0.14,
    }),
  );
  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1b1b1f',
      roughness: 0.88,
      metalness: 0.04,
      bumpMap: tireBump,
      bumpScale: 0.022,
    }),
  );
  const metalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.24,
      metalness: 0.88,
      bumpMap: metalBump,
      bumpScale: 0.003,
      roughnessMap: metalRough,
    }),
  );
  const engineDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: '#2e323b',
      roughness: 0.42,
      metalness: 0.76,
    }),
  );
  const bronzeCoverMat = track(
    new THREE.MeshStandardMaterial({
      color: '#6b5b47',
      roughness: 0.35,
      metalness: 0.78,
    }),
  );
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: '#141418',
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  const brakeRotorMat = track(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.25,
      metalness: 0.9,
      alphaMap: waveRotorAlpha,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
    }),
  );

  // Rider materials
  const helmet = track(
    new THREE.MeshPhysicalMaterial({
      color: gear.helmetColor,
      roughness: 0.16,
      metalness: 0.14,
      clearcoat: 0.92,
      clearcoatRoughness: 0.1,
    }),
  );
  const goggleLens = track(
    new THREE.MeshPhysicalMaterial({
      color:
        gear.goggleLens === 'gold_mirror'
          ? '#f59e0b'
          : gear.goggleLens === 'smoke_dark'
            ? '#1e293b'
            : gear.goggleLens === 'clear_rain'
              ? '#e2e8f0'
              : '#06b6d4',
      roughness: 0.07,
      metalness: 0.68,
      transmission: isSoftwareGl ? 0 : 0.25,
      clearcoat: 1.0,
    }),
  );
  const jersey = track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: jerseyTex,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  const pants = track(
    new THREE.MeshStandardMaterial({
      color: gear.pantsColor,
      roughness: 0.8,
      metalness: 0.05,
    }),
  );
  const boots = track(
    new THREE.MeshStandardMaterial({
      color: gear.bootsColor,
      roughness: 0.44,
      metalness: 0.12,
    }),
  );
  const gloves = track(
    new THREE.MeshStandardMaterial({
      color: gear.glovesColor,
      roughness: 0.74,
      metalness: 0.06,
    }),
  );

  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  chassisGroup.scale.setScalar(scaleFactor);
  root.add(chassisGroup);

  // Ground contact shadow disc
  const shadowGeo = track(new THREE.CircleGeometry(1.22, 28));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
    }),
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  // ------------------------------------------------------------------
  // 1. HYDROFORMED TWIN-SPAR PERIMETER FRAME, CRADLE & SUBFRAME
  // ------------------------------------------------------------------
  const headTubeGeo = track(new THREE.CylinderGeometry(0.036, 0.036, 0.19, 14));
  const headTube = new THREE.Mesh(headTubeGeo, frame);
  headTube.position.set(0, 0.87, 0.43);
  headTube.rotation.x = -0.44;
  chassisGroup.add(headTube);

  const sparPtsL = [
    new THREE.Vector3(0.026, 0.91, 0.43),
    new THREE.Vector3(0.115, 0.8, 0.25),
    new THREE.Vector3(0.132, 0.63, 0.06),
    new THREE.Vector3(0.115, 0.44, -0.15),
  ];
  const sparGeoL = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sparPtsL), 18, 0.024, 8, false));
  const sparGeoR = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mirrorPointsX(sparPtsL)), 18, 0.024, 8, false));
  chassisGroup.add(new THREE.Mesh(sparGeoL, frame), new THREE.Mesh(sparGeoR, frame));

  // Engine cradle downtubes
  const cradlePtsL = [
    new THREE.Vector3(0, 0.78, 0.39),
    new THREE.Vector3(0.065, 0.56, 0.27),
    new THREE.Vector3(0.075, 0.31, 0.14),
    new THREE.Vector3(0.085, 0.31, -0.14),
    new THREE.Vector3(0.11, 0.44, -0.15),
  ];
  const cradleGeoL = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cradlePtsL), 18, 0.015, 7, false));
  const cradleGeoR = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mirrorPointsX(cradlePtsL)), 18, 0.015, 7, false));
  chassisGroup.add(new THREE.Mesh(cradleGeoL, frame), new THREE.Mesh(cradleGeoR, frame));

  // Tapered alloy subframe spars (upper & lower brace)
  const subUpperPtsL = [
    new THREE.Vector3(0.105, 0.72, -0.05),
    new THREE.Vector3(0.095, 0.78, -0.34),
    new THREE.Vector3(0.078, 0.83, -0.68),
  ];
  const subLowerPtsL = [
    new THREE.Vector3(0.108, 0.52, -0.14),
    new THREE.Vector3(0.092, 0.67, -0.44),
    new THREE.Vector3(0.078, 0.83, -0.68),
  ];
  const subUGeoL = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(subUpperPtsL), 12, 0.014, 7, false));
  const subUGeoR = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mirrorPointsX(subUpperPtsL)), 12, 0.014, 7, false));
  const subLGeoL = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(subLowerPtsL), 12, 0.012, 7, false));
  const subLGeoR = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mirrorPointsX(subLowerPtsL)), 12, 0.012, 7, false));
  chassisGroup.add(
    new THREE.Mesh(subUGeoL, metalMat),
    new THREE.Mesh(subUGeoR, metalMat),
    new THREE.Mesh(subLGeoL, metalMat),
    new THREE.Mesh(subLGeoR, metalMat),
  );

  // ------------------------------------------------------------------
  // 2. ENGINE POWERTRAIN (CRANKCASE, CLUTCH/STATOR DOMES, RADIATORS, CHAIN)
  // ------------------------------------------------------------------
  const crankShape = new THREE.Shape();
  crankShape.moveTo(-0.14, -0.08);
  crankShape.quadraticCurveTo(-0.17, 0.05, -0.06, 0.11);
  crankShape.quadraticCurveTo(0.06, 0.12, 0.13, 0.04);
  crankShape.quadraticCurveTo(0.15, -0.08, 0.04, -0.11);
  crankShape.quadraticCurveTo(-0.08, -0.12, -0.14, -0.08);
  const crankGeo = track(
    new THREE.ExtrudeGeometry(crankShape, {
      depth: 0.19,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 2,
    }),
  );
  crankGeo.center();
  crankGeo.rotateY(Math.PI / 2);
  const crank = new THREE.Mesh(crankGeo, engineDarkMat);
  crank.position.set(0, 0.44, 0.01);
  chassisGroup.add(crank);

  // Right-side Billet Clutch Cover Dome & Sight Collar
  const clutchGeo = track(new THREE.CylinderGeometry(0.082, 0.09, 0.042, 18));
  clutchGeo.rotateZ(Math.PI / 2);
  const clutchCover = new THREE.Mesh(clutchGeo, bronzeCoverMat);
  clutchCover.position.set(0.115, 0.42, 0.02);
  chassisGroup.add(clutchCover);

  // Left-side Stator / Ignition Cover
  const statorGeo = track(new THREE.CylinderGeometry(0.072, 0.078, 0.036, 16));
  statorGeo.rotateZ(Math.PI / 2);
  const statorCover = new THREE.Mesh(statorGeo, bronzeCoverMat);
  statorCover.position.set(-0.112, 0.44, 0.05);
  chassisGroup.add(statorCover);

  // Sculpted Cylinder Barrel + Head + Cooling Fins
  const barrelProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.062, -0.09),
    new THREE.Vector2(0.068, -0.04),
    new THREE.Vector2(0.065, 0.03),
    new THREE.Vector2(0.082, 0.06),
    new THREE.Vector2(0.086, 0.095),
    new THREE.Vector2(0.052, 0.115),
    new THREE.Vector2(0.0, 0.115),
  ];
  const cylGeo = track(new THREE.LatheGeometry(barrelProfile, 14));
  const cyl = new THREE.Mesh(cylGeo, metalMat);
  cyl.scale.set(0.88, 1.0, 1.04);
  cyl.position.set(0, 0.61, 0.085);
  cyl.rotation.x = 0.2;
  chassisGroup.add(cyl);

  if (engineSpec.stroke === '2T') {
    const finGeo = track(new THREE.CylinderGeometry(0.088, 0.088, 0.006, 12));
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(finGeo, metalMat);
      fin.position.set(0, 0.56 + f * 0.024, 0.075 + f * 0.005);
      fin.rotation.x = 0.2;
      chassisGroup.add(fin);
    }
  } else {
    // 4-stroke valve cover cap
    const valveCapGeo = track(new THREE.CylinderGeometry(0.054, 0.064, 0.032, 12));
    const valveCap = new THREE.Mesh(valveCapGeo, engineDarkMat);
    valveCap.scale.set(0.95, 1, 1.12);
    valveCap.position.set(0, 0.72, 0.11);
    valveCap.rotation.x = 0.2;
    chassisGroup.add(valveCap);
  }

  // Dual Angled Radiators & Coolant Hoses
  const radShape = new THREE.Shape();
  radShape.moveTo(-0.065, -0.12);
  radShape.lineTo(0.065, -0.10);
  radShape.lineTo(0.055, 0.12);
  radShape.lineTo(-0.06, 0.11);
  radShape.closePath();
  const radGeo = track(
    new THREE.ExtrudeGeometry(radShape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 2,
    }),
  );
  radGeo.center();
  radGeo.rotateY(Math.PI / 2);

  const hosePtsL = [
    new THREE.Vector3(0.05, 0.64, 0.14),
    new THREE.Vector3(0.105, 0.68, 0.22),
    new THREE.Vector3(0.115, 0.73, 0.28),
  ];
  const hoseGeoL = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hosePtsL), 10, 0.011, 6, false));
  const hoseGeoR = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mirrorPointsX(hosePtsL)), 10, 0.011, 6, false));

  for (const side of [-1, 1]) {
    const rad = new THREE.Mesh(radGeo, metalMat);
    rad.position.set(side * 0.11, 0.74, 0.28);
    rad.rotation.y = side * -0.18;
    rad.rotation.x = 0.14;
    chassisGroup.add(rad);
  }
  chassisGroup.add(new THREE.Mesh(hoseGeoL, rubberMat), new THREE.Mesh(hoseGeoR, rubberMat));

  // CNC Footpegs, Brackets & Brake/Shift Pedals
  const pegShape = new THREE.Shape();
  pegShape.moveTo(0, -0.01);
  pegShape.lineTo(0.085, -0.008);
  pegShape.lineTo(0.085, 0.012);
  pegShape.lineTo(0, 0.014);
  pegShape.closePath();
  const pegGeo = track(
    new THREE.ExtrudeGeometry(pegShape, {
      depth: 0.042,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 1,
    }),
  );
  pegGeo.center();
  for (const side of [-1, 1]) {
    const peg = new THREE.Mesh(pegGeo, metalMat);
    peg.position.set(side * 0.175, 0.33, -0.08);
    chassisGroup.add(peg);
  }

  // ------------------------------------------------------------------
  // 3. EXHAUST SYSTEM (HYDROFORMED 2T CONE OR 4T TITANIUM MEGABOMB + MUFFLER)
  // ------------------------------------------------------------------
  if (engineSpec.stroke === '2T') {
    const pipePts2T = [
      new THREE.Vector3(0.0, 0.64, 0.16),
      new THREE.Vector3(0.075, 0.63, 0.31),
      new THREE.Vector3(0.175, 0.61, 0.34),
      new THREE.Vector3(0.18, 0.56, 0.16),
      new THREE.Vector3(0.145, 0.54, -0.06),
      new THREE.Vector3(0.125, 0.63, -0.26),
      new THREE.Vector3(0.12, 0.72, -0.44),
    ];
    const expChamberGeo = track(
      buildLoftedPipeGeo(
        pipePts2T,
        (t) => {
          // Tapered header -> hydroformed fat belly cone -> narrow stinger
          if (t < 0.18) return 0.02 + (t / 0.18) * 0.024;
          if (t < 0.58) return 0.044 + Math.sin(((t - 0.18) / 0.4) * Math.PI) * 0.022;
          return 0.044 - ((t - 0.58) / 0.42) * 0.027;
        },
        30,
        12,
      ),
    );
    const expChamber = new THREE.Mesh(expChamberGeo, exhaust);
    expChamber.castShadow = true;
    chassisGroup.add(expChamber);
  } else {
    const pipePts4T = [
      new THREE.Vector3(0.01, 0.65, 0.17),
      new THREE.Vector3(0.105, 0.62, 0.29),
      new THREE.Vector3(0.15, 0.53, 0.22),
      new THREE.Vector3(0.145, 0.49, 0.02),
      new THREE.Vector3(0.13, 0.59, -0.25),
      new THREE.Vector3(0.125, 0.71, -0.44),
    ];
    const headerGeo = track(
      buildLoftedPipeGeo(
        pipePts4T,
        (t) => {
          // Megabomb resonance chamber bulge near t=0.25
          const mega = Math.exp(-Math.pow((t - 0.26) / 0.09, 2)) * 0.015;
          return 0.019 + mega;
        },
        26,
        10,
      ),
    );
    const header = new THREE.Mesh(headerGeo, exhaust);
    header.castShadow = true;
    chassisGroup.add(header);
  }

  // Sculpted Hexa-Oval Muffler Canister + Carbon End-Cap
  const mufShape = new THREE.Shape();
  mufShape.moveTo(-0.03, -0.042);
  mufShape.lineTo(0.03, -0.042);
  mufShape.lineTo(0.042, 0);
  mufShape.lineTo(0.03, 0.042);
  mufShape.lineTo(-0.03, 0.042);
  mufShape.lineTo(-0.042, 0);
  mufShape.closePath();
  const mufflerGeo = track(
    new THREE.ExtrudeGeometry(mufShape, {
      depth: 0.35,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    }),
  );
  mufflerGeo.center();
  const muffler = new THREE.Mesh(mufflerGeo, exhaust);
  muffler.position.set(0.122, 0.77, -0.61);
  muffler.rotation.x = -0.28;
  muffler.castShadow = true;
  chassisGroup.add(muffler);

  const endCapGeo = track(new THREE.CylinderGeometry(0.022, 0.038, 0.065, 10));
  endCapGeo.rotateX(Math.PI / 2 - 0.28);
  const endCap = new THREE.Mesh(endCapGeo, carbonMat);
  endCap.position.set(0.122, 0.822, -0.78);
  chassisGroup.add(endCap);

  // ------------------------------------------------------------------
  // 4. SCULPTED TANK, RADIATOR SHROUDS, GRIPPER SEAT, REAR FENDER & SIDE PLATES
  // ------------------------------------------------------------------
  // Sculpted Fuel Tank (bezier side profile + smooth bevels)
  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.18, -0.06);
  tankShape.quadraticCurveTo(-0.08, 0.07, 0.08, 0.09);
  tankShape.quadraticCurveTo(0.19, 0.08, 0.2, 0.01);
  tankShape.quadraticCurveTo(0.16, -0.07, 0.02, -0.08);
  tankShape.quadraticCurveTo(-0.12, -0.08, -0.18, -0.06);
  const tankGeo = track(
    new THREE.ExtrudeGeometry(tankShape, {
      depth: 0.17,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 4,
    }),
  );
  tankGeo.center();
  tankGeo.rotateY(Math.PI / 2);
  const tank = new THREE.Mesh(tankGeo, secondary);
  tank.position.set(0, 0.88, 0.18);
  tank.castShadow = true;
  chassisGroup.add(tank);

  // Billet Fuel Cap
  const capGeo = track(new THREE.CylinderGeometry(0.028, 0.032, 0.022, 12));
  const fuelCap = new THREE.Mesh(capGeo, rubberMat);
  fuelCap.position.set(0, 0.995, 0.24);
  fuelCap.rotation.x = 0.2;
  chassisGroup.add(fuelCap);

  // Swept Curved Radiator Shrouds with Factory Graphics (tucked tightly against tank & radiator)
  const shroudShape = new THREE.Shape();
  shroudShape.moveTo(-0.14, 0.05);
  shroudShape.bezierCurveTo(0.02, 0.08, 0.2, 0.04, 0.31, -0.02);
  shroudShape.bezierCurveTo(0.29, -0.12, 0.21, -0.2, 0.11, -0.21);
  shroudShape.bezierCurveTo(0.01, -0.18, -0.08, -0.1, -0.14, -0.03);
  shroudShape.closePath();
  const shroudGeoL = track(
    new THREE.ExtrudeGeometry(shroudShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 3,
    }),
  );
  shroudGeoL.center();
  shroudGeoL.rotateY(-Math.PI / 2); // +X of shape now points along +Z (forward)
  normalizePlanarUVs(shroudGeoL, 'z', 'y', false);

  const shroudGeoR = track(shroudGeoL.clone());
  normalizePlanarUVs(shroudGeoR, 'z', 'y', true);

  const shroudL = new THREE.Mesh(shroudGeoL, shroudMat);
  shroudL.position.set(0.145, 0.84, 0.21);
  shroudL.rotation.y = -0.13;
  shroudL.rotation.x = 0.05;
  shroudL.castShadow = true;

  const shroudR = new THREE.Mesh(shroudGeoR, shroudMat);
  shroudR.position.set(-0.145, 0.84, 0.21);
  shroudR.rotation.y = 0.13;
  shroudR.rotation.x = 0.05;
  shroudR.castShadow = true;
  chassisGroup.add(shroudL, shroudR);

  // Stepped Ribbed Gripper Seat (contoured tank rise -> rider pocket -> rear kick)
  const seatShape = new THREE.Shape();
  seatShape.moveTo(-0.32, 0.02);
  seatShape.bezierCurveTo(-0.15, 0.01, 0.02, 0.0, 0.16, 0.03);
  seatShape.bezierCurveTo(0.24, 0.06, 0.28, 0.09, 0.31, 0.08);
  seatShape.lineTo(0.29, 0.01);
  seatShape.bezierCurveTo(0.1, -0.05, -0.16, -0.05, -0.32, -0.02);
  seatShape.closePath();
  const seatGeo = track(
    new THREE.ExtrudeGeometry(seatShape, {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.026,
      bevelSize: 0.022,
      bevelSegments: 4,
    }),
  );
  seatGeo.center();
  seatGeo.rotateY(Math.PI / 2);
  normalizePlanarUVs(seatGeo, 'x', 'z');
  const seatMesh = new THREE.Mesh(seatGeo, seat);
  seatMesh.position.set(0, 0.865, -0.13);
  seatMesh.castShadow = true;
  chassisGroup.add(seatMesh);

  // Arched Swept Rear Fender (smooth curved spline loft — zero flat slab!)
  const rearFenderGeo = track(
    buildCurvedFenderGeo(
      [
        new THREE.Vector3(0, 0.855, -0.36),
        new THREE.Vector3(0, 0.88, -0.56),
        new THREE.Vector3(0, 0.87, -0.76),
        new THREE.Vector3(0, 0.905, -0.94),
      ],
      (t) => 0.21 - t * 0.1,
      (t) => 0.028 * (1 - t * 0.45),
      (t) => 0.016 - t * 0.005,
      16,
      8,
    ),
  );
  const rearFender = new THREE.Mesh(rearFenderGeo, plastics);
  rearFender.castShadow = true;
  chassisGroup.add(rearFender);

  // Under-fender rubber mudflap protecting shock
  const flapGeo = track(new THREE.BoxGeometry(0.11, 0.2, 0.008));
  const mudFlap = new THREE.Mesh(flapGeo, rubberMat);
  mudFlap.position.set(0, 0.64, -0.25);
  mudFlap.rotation.x = 0.22;
  chassisGroup.add(mudFlap);

  // Sculpted Side Number Plates / Airbox Covers
  const sideShape = new THREE.Shape();
  sideShape.moveTo(-0.18, 0.04);
  sideShape.bezierCurveTo(-0.04, 0.08, 0.12, 0.06, 0.2, 0.0);
  sideShape.bezierCurveTo(0.18, -0.07, 0.04, -0.11, -0.14, -0.08);
  sideShape.closePath();
  const sidePlateGeoL = track(
    new THREE.ExtrudeGeometry(sideShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    }),
  );
  sidePlateGeoL.center();
  sidePlateGeoL.rotateY(Math.PI / 2);
  normalizePlanarUVs(sidePlateGeoL, 'z', 'y', true);
  const sidePlateGeoR = track(sidePlateGeoL.clone());
  normalizePlanarUVs(sidePlateGeoR, 'z', 'y', false);

  const spL = new THREE.Mesh(sidePlateGeoL, plate);
  spL.position.set(0.125, 0.77, -0.45);
  spL.rotation.y = 0.07;
  spL.rotation.x = -0.08;

  const spR = new THREE.Mesh(sidePlateGeoR, plate);
  spR.position.set(-0.125, 0.77, -0.45);
  spR.rotation.y = -0.07;
  spR.rotation.x = -0.08;
  chassisGroup.add(spL, spR);

  // ------------------------------------------------------------------
  // 5. TAPERED CAST SWINGARM, COIL SHOCK, CHAIN & REAR WHEEL
  // ------------------------------------------------------------------
  const rearSwingarmGroup = new THREE.Group();
  rearSwingarmGroup.position.set(0, 0.42, -0.15);
  chassisGroup.add(rearSwingarmGroup);

  const swingShape = new THREE.Shape();
  swingShape.moveTo(0.03, 0.045);
  swingShape.lineTo(-0.56, 0.018);
  swingShape.lineTo(-0.59, -0.025);
  swingShape.lineTo(-0.52, -0.036);
  swingShape.lineTo(0.03, -0.045);
  swingShape.closePath();
  const swingarmGeo = track(
    new THREE.ExtrudeGeometry(swingShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
    }),
  );
  swingarmGeo.center();
  swingarmGeo.rotateY(Math.PI / 2);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(swingarmGeo, metalMat);
    arm.position.set(side * 0.11, -0.035, -0.28);
    arm.rotation.y = side * -0.03;
    rearSwingarmGroup.add(arm);
  }

  // Chain slider & rear chain loop
  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.075, 0.04, 0.04),
    new THREE.Vector3(-0.075, 0.07, -0.56),
    new THREE.Vector3(-0.075, -0.07, -0.68),
    new THREE.Vector3(-0.075, -0.21, -0.56),
    new THREE.Vector3(-0.075, -0.04, 0.04),
  ], true);
  const chainGeo = track(new THREE.TubeGeometry(chainCurve, 32, 0.007, 5, true));
  const chainMesh = new THREE.Mesh(chainGeo, engineDarkMat);
  rearSwingarmGroup.add(chainMesh);

  // Rear Brake Caliper Housing
  const caliperGeo = track(new THREE.BoxGeometry(0.042, 0.07, 0.08));
  const rearCaliper = new THREE.Mesh(caliperGeo, metalMat);
  rearCaliper.position.set(0.082, 0.03, -0.53);
  rearSwingarmGroup.add(rearCaliper);

  // Helical Coil-Over Monoshock + Piggyback Reservoir
  const shockGroup = new THREE.Group();
  shockGroup.position.set(0, 0.18, -0.1);
  shockGroup.rotation.x = -0.45;
  rearSwingarmGroup.add(shockGroup);

  const shockShaftGeo = track(new THREE.CylinderGeometry(0.01, 0.01, 0.34, 8));
  const shockShaft = new THREE.Mesh(shockShaftGeo, metalMat);
  shockGroup.add(shockShaft);

  const shockBodyGeo = track(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 12));
  const shockBody = new THREE.Mesh(shockBodyGeo, engineDarkMat);
  shockBody.position.y = 0.07;
  shockGroup.add(shockBody);

  const springCurve = new HelicalSpringCurve(0.034, 0.22, 7);
  const springGeo = track(new THREE.TubeGeometry(springCurve, 64, 0.0065, 6, false));
  const springMesh = new THREE.Mesh(springGeo, forkTube);
  springMesh.position.y = -0.02;
  shockGroup.add(springMesh);

  const piggyGeo = track(new THREE.CylinderGeometry(0.02, 0.02, 0.09, 10));
  const piggy = new THREE.Mesh(piggyGeo, rim);
  piggy.position.set(0.034, 0.11, -0.025);
  shockGroup.add(piggy);

  const rearWheelGroup = buildSpokedWheel(0.345, 0.125, rim, tireMat, metalMat, brakeRotorMat, true, track);
  rearWheelGroup.position.set(0, -0.07, -0.56);
  rearSwingarmGroup.add(rearWheelGroup);

  // ------------------------------------------------------------------
  // 6. FRONT ASSEMBLY (CNC CLAMPS, USD FORKS, GUARDS, FATBAR, FENDER, PLATE, WHEEL)
  // ------------------------------------------------------------------
  const frontAssembly = new THREE.Group();
  frontAssembly.position.set(0, 0.94, 0.46);
  frontAssembly.rotation.x = -0.44;
  chassisGroup.add(frontAssembly);

  // Sculpted CNC Triple Clamps
  const clampShape = new THREE.Shape();
  clampShape.absarc(-0.095, 0, 0.036, Math.PI * 0.5, Math.PI * 1.5, false);
  clampShape.lineTo(0.095, -0.036);
  clampShape.absarc(0.095, 0, 0.036, -Math.PI * 0.5, Math.PI * 0.5, false);
  clampShape.closePath();
  const clampGeo = track(
    new THREE.ExtrudeGeometry(clampShape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    }),
  );
  clampGeo.center();
  clampGeo.rotateX(Math.PI / 2);

  const upperClamp = new THREE.Mesh(clampGeo, metalMat);
  const lowerClamp = new THREE.Mesh(clampGeo, metalMat);
  lowerClamp.position.y = -0.18;
  frontAssembly.add(upperClamp, lowerClamp);

  // Bar Risers
  const riserGeo = track(new THREE.CylinderGeometry(0.015, 0.018, 0.06, 8));
  for (const side of [-1, 1]) {
    const riser = new THREE.Mesh(riserGeo, metalMat);
    riser.position.set(side * 0.048, 0.032, -0.015);
    frontAssembly.add(riser);
  }

  // USD Fork Uppers, Chrome Sliders & Wrap-Around Lower Fork Guards
  const upperForkGeo = track(new THREE.CylinderGeometry(0.027, 0.027, 0.5, 12));
  const lowerForkGeo = track(new THREE.CylinderGeometry(0.021, 0.021, 0.48, 12));
  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.032, 0);
  guardShape.lineTo(0.032, 0);
  guardShape.lineTo(0.026, 0.25);
  guardShape.lineTo(-0.026, 0.25);
  guardShape.closePath();
  const guardGeo = track(
    new THREE.ExtrudeGeometry(guardShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
    }),
  );
  guardGeo.center();

  for (const side of [-1, 1]) {
    const uf = new THREE.Mesh(upperForkGeo, forkTube);
    uf.position.set(side * 0.098, -0.22, 0);
    frontAssembly.add(uf);

    const lf = new THREE.Mesh(lowerForkGeo, metalMat);
    lf.position.set(side * 0.098, -0.47, 0);
    frontAssembly.add(lf);

    const fg = new THREE.Mesh(guardGeo, plastics);
    fg.position.set(side * 0.098, -0.51, 0.028);
    frontAssembly.add(fg);
  }

  // Radial Front Brake Caliper + Curved Brake Line
  const frontCaliper = new THREE.Mesh(caliperGeo, metalMat);
  frontCaliper.position.set(0.078, -0.58, -0.045);
  frontCaliper.rotation.x = 0.5;
  frontAssembly.add(frontCaliper);

  const brakeLineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 0.075, 0.015),
    new THREE.Vector3(0.11, -0.05, 0.08),
    new THREE.Vector3(0.085, -0.35, 0.05),
    new THREE.Vector3(0.08, -0.57, -0.03),
  ]);
  const brakeLineGeo = track(new THREE.TubeGeometry(brakeLineCurve, 14, 0.0045, 5, false));
  const brakeLine = new THREE.Mesh(brakeLineGeo, rubberMat);
  frontAssembly.add(brakeLine);

  // Tapered Fatbar Handlebars (swept multi-point curve), Crossbar Pad, Grips, Levers & Handguards
  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.39, 0.078, -0.065),
    new THREE.Vector3(-0.22, 0.098, -0.018),
    new THREE.Vector3(-0.11, 0.064, -0.014),
    new THREE.Vector3(0, 0.062, -0.014),
    new THREE.Vector3(0.11, 0.064, -0.014),
    new THREE.Vector3(0.22, 0.098, -0.018),
    new THREE.Vector3(0.39, 0.078, -0.065),
  ]);
  const barGeo = track(new THREE.TubeGeometry(barCurve, 24, 0.013, 8, false));
  const bar = new THREE.Mesh(barGeo, handlebar);
  frontAssembly.add(bar);

  const padGeo = track(new THREE.CylinderGeometry(0.025, 0.025, 0.19, 10));
  padGeo.rotateZ(Math.PI / 2);
  const barPad = new THREE.Mesh(padGeo, plastics);
  barPad.position.set(0, 0.072, -0.014);
  frontAssembly.add(barPad);

  const gripGeo = track(new THREE.CylinderGeometry(0.019, 0.019, 0.125, 10));
  gripGeo.rotateZ(Math.PI / 2);
  const leverGeo = track(new THREE.BoxGeometry(0.11, 0.009, 0.014));
  const roostGuardShape = new THREE.Shape();
  roostGuardShape.moveTo(0, -0.02);
  roostGuardShape.quadraticCurveTo(0.08, -0.03, 0.13, 0.0);
  roostGuardShape.quadraticCurveTo(0.1, 0.04, 0.0, 0.035);
  roostGuardShape.closePath();
  const roostGuardGeo = track(
    new THREE.ExtrudeGeometry(roostGuardShape, {
      depth: 0.01,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
    }),
  );
  roostGuardGeo.center();

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(gripGeo, rubberMat);
    grip.position.set(side * 0.325, 0.086, -0.046);
    grip.rotation.y = side * -0.24;
    grip.rotation.z = side * -0.11;
    frontAssembly.add(grip);

    const lever = new THREE.Mesh(leverGeo, metalMat);
    lever.position.set(side * 0.28, 0.088, -0.005);
    lever.rotation.y = side * -0.3;
    frontAssembly.add(lever);

    const handguard = new THREE.Mesh(roostGuardGeo, plastics);
    handguard.position.set(side * 0.33, 0.095, 0.02);
    handguard.rotation.y = side * -0.35;
    frontAssembly.add(handguard);
  }

  // Sculpted Front Stadium Number Plate
  const fPlateShape = new THREE.Shape();
  fPlateShape.moveTo(-0.085, 0.12);
  fPlateShape.quadraticCurveTo(0, 0.145, 0.085, 0.12);
  fPlateShape.bezierCurveTo(0.12, 0.04, 0.105, -0.06, 0.07, -0.12);
  fPlateShape.quadraticCurveTo(0, -0.14, -0.07, -0.12);
  fPlateShape.bezierCurveTo(-0.105, -0.06, -0.12, 0.04, -0.085, 0.12);
  const frontPlateGeo = track(
    new THREE.ExtrudeGeometry(fPlateShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 2,
    }),
  );
  frontPlateGeo.center();
  normalizePlanarUVs(frontPlateGeo, 'x', 'y');
  const frontPlate = new THREE.Mesh(frontPlateGeo, plate);
  frontPlate.position.set(0, -0.055, 0.078);
  frontPlate.rotation.x = 0.08;
  frontAssembly.add(frontPlate);

  // Curved High MX Front Fender (lofted gull-wing profile tapering to pointed tip)
  const frontFenderGeo = track(
    buildCurvedFenderGeo(
      [
        new THREE.Vector3(0, -0.19, -0.08),
        new THREE.Vector3(0, -0.18, 0.1),
        new THREE.Vector3(0, -0.165, 0.28),
        new THREE.Vector3(0, -0.205, 0.44),
        new THREE.Vector3(0, -0.26, 0.54),
      ],
      (t) => (t < 0.25 ? 0.15 : 0.15 - (t - 0.25) * 0.09),
      (t) => 0.026 * (1 - t * 0.4),
      (t) => 0.015 - t * 0.005,
      16,
      8,
    ),
  );
  const frontFender = new THREE.Mesh(frontFenderGeo, plastics);
  frontFender.castShadow = true;
  frontAssembly.add(frontFender);

  // Front Wheel (21-inch)
  const frontWheelGroup = buildSpokedWheel(0.365, 0.095, rim, tireMat, metalMat, brakeRotorMat, false, track);
  frontWheelGroup.position.set(0, -0.68, 0.03);
  frontAssembly.add(frontWheelGroup);

  // First-person Handlebar Camera Anchor
  const firstPersonAnchor = new THREE.Object3D();
  firstPersonAnchor.position.set(0, 0.36, -0.18);
  frontAssembly.add(firstPersonAnchor);

  // ------------------------------------------------------------------
  // 7. SCULPTED ARTICULATED MOTOCROSS RIDER (ZERO BOXY BLOCKS)
  // ------------------------------------------------------------------
  const riderGroup = new THREE.Group();
  riderGroup.position.set(0, 0.81, -0.16);
  chassisGroup.add(riderGroup);

  const bulk = gear.bodyBuild === 'lean' ? 0.9 : gear.bodyBuild === 'heavy' ? 1.12 : 1.0;

  // Contoured Pelvis & Waist Overlap
  const pelvisGeo = track(new THREE.CapsuleGeometry(0.095 * bulk, 0.12 * bulk, 6, 12));
  pelvisGeo.rotateZ(Math.PI / 2);
  const pelvis = new THREE.Mesh(pelvisGeo, pants);
  pelvis.position.set(0, 0.065, 0.01);
  riderGroup.add(pelvis);

  // Sculpted Legs (Thigh -> Knee Guard -> Lower Shin -> Articulated MX Boot w/ Shin Plate & Buckles)
  const thighGeo = track(new THREE.CapsuleGeometry(0.066 * bulk, 0.25, 6, 10));
  const kneeGeo = track(new THREE.SphereGeometry(0.068 * bulk, 10, 10));
  const calfGeo = track(new THREE.CapsuleGeometry(0.056 * bulk, 0.18, 6, 10));

  const bootSideShape = new THREE.Shape();
  bootSideShape.moveTo(-0.075, -0.14);
  bootSideShape.lineTo(0.105, -0.14);
  bootSideShape.quadraticCurveTo(0.125, -0.11, 0.095, -0.075);
  bootSideShape.lineTo(0.04, -0.04);
  bootSideShape.lineTo(0.055, 0.15);
  bootSideShape.lineTo(-0.055, 0.15);
  bootSideShape.lineTo(-0.06, -0.06);
  bootSideShape.quadraticCurveTo(-0.08, -0.1, -0.075, -0.14);
  const bootGeo = track(
    new THREE.ExtrudeGeometry(bootSideShape, {
      depth: 0.068,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.014,
      bevelSegments: 3,
    }),
  );
  bootGeo.center();
  bootGeo.rotateY(-Math.PI / 2);

  const buckleGeo = track(new THREE.BoxGeometry(0.016, 0.014, 0.055));

  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(thighGeo, pants);
    thigh.position.set(side * 0.128, 0.0, 0.13);
    thigh.rotation.x = 1.06;
    thigh.rotation.z = side * -0.12;
    riderGroup.add(thigh);

    const knee = new THREE.Mesh(kneeGeo, pants);
    knee.position.set(side * 0.15, -0.09, 0.27);
    riderGroup.add(knee);

    const calf = new THREE.Mesh(calfGeo, pants);
    calf.position.set(side * 0.156, -0.21, 0.205);
    calf.rotation.x = -0.36;
    riderGroup.add(calf);

    const boot = new THREE.Mesh(bootGeo, boots);
    boot.position.set(side * 0.164, -0.35, 0.145);
    boot.rotation.x = -0.08;
    boot.castShadow = true;
    riderGroup.add(boot);

    for (let b = 0; b < 3; b++) {
      const buckle = new THREE.Mesh(buckleGeo, metalMat);
      buckle.position.set(side * 0.204, -0.39 + b * 0.07, 0.145);
      riderGroup.add(buckle);
    }
  }

  // Articulated Torso, Neck Brace, Bent Arms & Gloves
  const riderTorsoGroup = new THREE.Group();
  riderTorsoGroup.position.set(0, 0.11, 0.02);
  riderGroup.add(riderTorsoGroup);

  // Tapered Athletic Torso via LatheGeometry (seamless overlap into pelvis & shoulders)
  const torsoProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.19),
    new THREE.Vector2(0.112 * bulk, -0.18),
    new THREE.Vector2(0.118 * bulk, -0.06),
    new THREE.Vector2(0.148 * bulk, 0.08),
    new THREE.Vector2(0.166 * bulk, 0.17),
    new THREE.Vector2(0.082 * bulk, 0.235),
    new THREE.Vector2(0.0, 0.24),
  ];
  const torsoGeo = track(new THREE.LatheGeometry(torsoProfile, 18));
  torsoGeo.scale(1.06, 1.0, 0.7);
  const torso = new THREE.Mesh(torsoGeo, jersey);
  torso.position.set(0, 0.185, 0.055);
  torso.rotation.x = 0.42;
  torso.castShadow = true;
  riderTorsoGroup.add(torso);

  // Neck & MX Neck-Brace Collar bridging torso to helmet cleanly
  const neckGeo = track(new THREE.CylinderGeometry(0.048 * bulk, 0.062 * bulk, 0.14, 12));
  const neck = new THREE.Mesh(neckGeo, rubberMat);
  neck.position.set(0, 0.415, 0.148);
  neck.rotation.x = 0.22;
  riderTorsoGroup.add(neck);

  const collarGeo = track(new THREE.TorusGeometry(0.092 * bulk, 0.022, 8, 18));
  collarGeo.rotateX(Math.PI / 2 + 0.35);
  const neckBrace = new THREE.Mesh(collarGeo, secondary);
  neckBrace.position.set(0, 0.375, 0.135);
  riderTorsoGroup.add(neckBrace);

  // Sculpted Shoulder Caps, Elbow Joints, Arms & Gloves
  const shoulderGeo = track(new THREE.SphereGeometry(0.068 * bulk, 10, 8));
  const upperArmGeo = track(new THREE.CapsuleGeometry(0.045 * bulk, 0.19, 5, 8));
  const elbowGeo = track(new THREE.SphereGeometry(0.046 * bulk, 8, 8));
  const forearmGeo = track(new THREE.CapsuleGeometry(0.039 * bulk, 0.2, 5, 8));
  const gloveGeo = track(new THREE.CapsuleGeometry(0.036, 0.048, 5, 8));

  for (const side of [-1, 1]) {
    const sh = new THREE.Mesh(shoulderGeo, jersey);
    sh.position.set(side * 0.165 * bulk, 0.33, 0.125);
    riderTorsoGroup.add(sh);

    const uArm = new THREE.Mesh(upperArmGeo, jersey);
    uArm.position.set(side * 0.205, 0.26, 0.23);
    uArm.rotation.x = -0.88;
    uArm.rotation.z = side * 0.24;
    riderTorsoGroup.add(uArm);

    const elbow = new THREE.Mesh(elbowGeo, jersey);
    elbow.position.set(side * 0.245, 0.195, 0.325);
    riderTorsoGroup.add(elbow);

    const fArm = new THREE.Mesh(forearmGeo, jersey);
    fArm.position.set(side * 0.28, 0.155, 0.435);
    fArm.rotation.x = -1.36;
    fArm.rotation.z = side * 0.16;
    riderTorsoGroup.add(fArm);

    const glove = new THREE.Mesh(gloveGeo, gloves);
    glove.position.set(side * 0.315, 0.115, 0.56);
    glove.rotation.z = Math.PI / 2;
    riderTorsoGroup.add(glove);
  }

  // ------------------------------------------------------------------
  // 8. AERODYNAMIC MX HELMET (CONTOURED SHELL, FLUSH SWEPT VISOR, V-TAPER CHIN GUARD & GOGGLES)
  // ------------------------------------------------------------------
  const riderHeadGroup = new THREE.Group();
  riderHeadGroup.position.set(0, 0.515, 0.17);
  riderTorsoGroup.add(riderHeadGroup);

  // Contoured Helmet Crown Shell + Rear Aero Spoiler
  const shellGeo = track(new THREE.SphereGeometry(0.132, 20, 16));
  const shell = new THREE.Mesh(shellGeo, helmet);
  shell.scale.set(0.94, 1.0, 1.15);
  shell.castShadow = true;
  riderHeadGroup.add(shell);

  const spoilerGeo = track(
    buildCurvedFenderGeo(
      [
        new THREE.Vector3(0, 0.04, -0.09),
        new THREE.Vector3(0, 0.025, -0.145),
        new THREE.Vector3(0, 0.015, -0.178),
      ],
      (t) => 0.13 - t * 0.05,
      () => 0.018,
      (t) => 0.018 - t * 0.01,
      6,
      6,
    ),
  );
  const spoiler = new THREE.Mesh(spoilerGeo, secondary);
  riderHeadGroup.add(spoiler);

  // Sleek Angular Sculpted Chin Bar + Mouth Vent Grille
  const chinShape = new THREE.Shape();
  chinShape.moveTo(-0.045, -0.025);
  chinShape.lineTo(0.115, -0.068);
  chinShape.quadraticCurveTo(0.148, -0.045, 0.135, -0.012);
  chinShape.lineTo(0.05, 0.008);
  chinShape.lineTo(-0.045, 0.012);
  chinShape.closePath();
  const chinGeo = track(
    new THREE.ExtrudeGeometry(chinShape, {
      depth: 0.088,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.016,
      bevelSegments: 3,
    }),
  );
  chinGeo.center();
  chinGeo.rotateY(-Math.PI / 2);
  const chin = new THREE.Mesh(chinGeo, helmet);
  chin.position.set(0, -0.056, 0.086);
  riderHeadGroup.add(chin);

  const ventGeo = track(new THREE.CylinderGeometry(0.022, 0.026, 0.02, 8));
  ventGeo.rotateX(Math.PI / 2);
  const mouthVent = new THREE.Mesh(ventGeo, rubberMat);
  mouthVent.scale.set(1.45, 0.85, 1);
  mouthVent.position.set(0, -0.062, 0.178);
  riderHeadGroup.add(mouthVent);

  // Flush Swept Curved MX Visor Peak (hugging helmet brow cleanly)
  const visorGeo = track(
    buildCurvedFenderGeo(
      [
        new THREE.Vector3(0, 0.068, 0.025),
        new THREE.Vector3(0, 0.072, 0.115),
        new THREE.Vector3(0, 0.062, 0.2),
        new THREE.Vector3(0, 0.045, 0.255),
      ],
      (t) => 0.185 - t * 0.075,
      (t) => 0.03 * (1 - t * 0.28),
      (t) => 0.011 - t * 0.004,
      10,
      8,
    ),
  );
  const visor = new THREE.Mesh(visorGeo, secondary);
  riderHeadGroup.add(visor);

  // Wrap-Around Curved Goggles + Elastic Strap
  const goggleFrameGeo = track(
    new THREE.CylinderGeometry(0.132, 0.132, 0.06, 18, 1, true, -0.64, 1.28),
  );
  const goggleFrame = new THREE.Mesh(goggleFrameGeo, rubberMat);
  goggleFrame.position.set(0, 0.016, 0.02);
  riderHeadGroup.add(goggleFrame);

  const goggleLensGeo = track(
    new THREE.CylinderGeometry(0.135, 0.135, 0.044, 18, 1, true, -0.56, 1.12),
  );
  const goggleLensMesh = new THREE.Mesh(goggleLensGeo, goggleLens);
  goggleLensMesh.position.set(0, 0.016, 0.024);
  riderHeadGroup.add(goggleLensMesh);

  const strapGeo = track(new THREE.TorusGeometry(0.133, 0.011, 6, 24));
  strapGeo.rotateX(Math.PI / 2);
  const goggleStrap = new THREE.Mesh(strapGeo, secondary);
  goggleStrap.scale.set(0.96, 1.14, 1);
  goggleStrap.position.set(0, 0.016, 0);
  riderHeadGroup.add(goggleStrap);

  return {
    root,
    chassisGroup,
    frontAssembly,
    frontWheelGroup,
    rearSwingarmGroup,
    rearWheelGroup,
    riderGroup,
    riderTorsoGroup,
    riderHeadGroup,
    contactShadow,
    materials: {
      plastics,
      secondary,
      frame,
      seat,
      rim,
      forkTube,
      handlebar,
      exhaust,
      plate,
      helmet,
      goggleLens,
      jersey,
      pants,
      boots,
      gloves,
    },
    firstPersonAnchor,
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
