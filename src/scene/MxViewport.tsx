import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  DEFAULT_BIKE_SETUP,
  DEFAULT_RIDER_GEAR,
  MANUFACTURERS,
  WEATHER_CONFIG,
  getEngineClass,
  getTrack,
  type BikeSetupConfig,
  type CameraMode,
  type ControllerSettings,
  type GameModeId,
  type GraphicsSettings,
  type RiderGearConfig,
  type WeatherId,
} from '../sim/catalog';
import { TrackSurface } from '../sim/TrackSurface';
import { BikeController, type BikeTelemetrySnapshot } from '../sim/BikeController';
import { LapManager, type RaceSnapshot } from '../sim/LapManager';
import { BikeGamepadInput, type GamepadStatus } from '../sim/BikeGamepadInput';
import { AudioEngine } from '../sim/AudioEngine';
import { buildMotocrossBikeRig, type BuiltBikeRig } from './BikeMeshBuilder';
import { createBannerTexture, createDirtAlbedoAndBump, createSkyDomeTexture } from './ProceduralTextures';

export type SimScreenState = 'title' | 'playing' | 'paused' | 'gameover' | 'garage' | 'tracks' | 'settings';

export interface ViewportHudFrame {
  telemetry: BikeTelemetrySnapshot;
  race: RaceSnapshot;
  gamepad: GamepadStatus;
}

export interface MxViewportProps {
  screenState: SimScreenState;
  trackId: string;
  weather: WeatherId;
  gameMode: GameModeId;
  bikeSetup: BikeSetupConfig;
  riderGear: RiderGearConfig;
  controllerSettings: ControllerSettings;
  graphicsSettings: GraphicsSettings;
  resetSignal: number;
  cameraCycleSignal: number;
  inputHub: BikeGamepadInput;
  audioEngine: AudioEngine;
  onHudUpdate: (frame: ViewportHudFrame) => void;
  onRaceFinish: (race: RaceSnapshot, telemetry: BikeTelemetrySnapshot) => void;
  onPauseToggle: () => void;
  onCameraCycle: () => void;
}

// Pre-allocated scratch math helpers (zero GC inside render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _eulerA = new THREE.Euler(0, 0, 0, 'YXZ');
const _matA = new THREE.Matrix4();
const _scaleA = new THREE.Vector3();

const SOIL_COLORS: Record<string, [number, number, number]> = {
  loam: [0.36, 0.22, 0.13],
  clay: [0.56, 0.26, 0.15],
  hardpack: [0.48, 0.39, 0.29],
  sand: [0.68, 0.56, 0.36],
  mud: [0.24, 0.17, 0.11],
  grass: [0.18, 0.32, 0.14],
};

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
}

interface RivalState {
  rig: BuiltBikeRig;
  sNorm: number;
  lap: number;
  speedBase: number;
  lateralOffset: number;
}

export function MxViewport(props: MxViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  // Track which dynamic props changed so scene rebuilds cleanly without tearing down WebGLRenderer
  const prevTrackRef = useRef(props.trackId);
  const prevWeatherRef = useRef(props.weather);
  const prevModeRef = useRef(props.gameMode);
  const prevSetupHashRef = useRef(JSON.stringify(props.bikeSetup) + JSON.stringify(props.riderGear));
  const prevResetRef = useRef(props.resetSignal);
  const prevCamCycleRef = useRef(props.cameraCycleSignal);
  const prevScreenRef = useRef<SimScreenState>(props.screenState);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    const weatherCfg = WEATHER_CONFIG[propsRef.current.weather];
    scene.background = new THREE.Color(weatherCfg.skyHorizon);
    scene.fog = new THREE.FogExp2(weatherCfg.skyHorizon, weatherCfg.fogDensity);

    // Procedural Atmospheric Sky Dome
    let skyTex = createSkyDomeTexture(weatherCfg.skyTop, weatherCfg.skyHorizon);
    const skyGeo = new THREE.SphereGeometry(340, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.15,
      650,
    );

    // Studio-grade Outdoor Motocross Lighting Rig (Warm sun + Cool hemisphere + Rim fill)
    const hemiLight = new THREE.HemisphereLight(weatherCfg.skyTop, '#5c4028', 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(weatherCfg.sunColor, weatherCfg.sunIntensity);
    sunLight.position.set(85, 115, 65);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 280;
    const d = 75;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // Simulation Systems
    const trackSurface = new TrackSurface(getTrack(propsRef.current.trackId));
    const bikeController = new BikeController(propsRef.current.bikeSetup);
    const lapManager = new LapManager(trackSurface.track.defaultLaps, propsRef.current.gameMode);

    const startPose = trackSurface.getStartPose();
    bikeController.spawnAt(startPose.x, startPose.y, startPose.z, startPose.yaw);

    // Terrain & Track Props Group
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const { albedo: dirtAlbedo, bump: dirtBump } = createDirtAlbedoAndBump(maxAniso);
    const terrainMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: dirtAlbedo,
      bumpMap: dirtBump,
      bumpScale: 0.14,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
    });

    let terrainGeo: THREE.PlaneGeometry | null = null;
    let terrainMesh: THREE.Mesh | null = null;
    let propsDisposables: Array<{ dispose: () => void }> = [];

    const rebuildWorld = () => {
      while (worldGroup.children.length > 0) {
        worldGroup.remove(worldGroup.children[0]);
      }
      for (const item of propsDisposables) item.dispose();
      propsDisposables = [];

      const segs = 128;
      const size = 460;
      terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
      terrainGeo.rotateX(-Math.PI / 2);

      const pos = terrainGeo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const trackSoil = SOIL_COLORS[trackSurface.track.soilType] ?? SOIL_COLORS.loam;
      const grassColor = SOIL_COLORS.grass;

      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const q = trackSurface.getRawHeightAt(vx, vz);
        pos.setY(i, q.height);

        const halfW = trackSurface.track.trackWidthM * 0.5;
        const t = Math.max(0, Math.min(1, (q.distFromCenter - halfW * 0.85) / (halfW * 0.45)));
        // Darken center racing groove slightly
        const groove = q.distFromCenter < halfW * 0.45 ? 0.84 : 1.0;

        colors[i * 3] = (trackSoil[0] * groove) * (1 - t) + grassColor[0] * t;
        colors[i * 3 + 1] = (trackSoil[1] * groove) * (1 - t) + grassColor[1] * t;
        colors[i * 3 + 2] = (trackSoil[2] * groove) * (1 - t) + grassColor[2] * t;
      }

      terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      terrainGeo.computeVertexNormals();
      propsDisposables.push(terrainGeo);

      terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
      terrainMesh.receiveShadow = true;
      worldGroup.add(terrainMesh);

      // Finish / Start Arch Truss Banner positioned 22m down the straight
      const s0 = trackSurface.getSampleAtS(0.022);
      const yaw0 = Math.atan2(s0.tx, s0.tz);
      const archGroup = new THREE.Group();
      archGroup.position.set(s0.x, s0.y, s0.z);
      archGroup.rotation.y = yaw0;

      const archHalfSpan = trackSurface.track.trackWidthM * 0.5 + 0.85;
      const pillarBaseGeo = new THREE.CylinderGeometry(0.42, 0.56, 0.75, 8);
      const pillarGeo = new THREE.CylinderGeometry(0.24, 0.28, 6.2, 10);
      const pillarCollarGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
      const pillarMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.75 });
      const accentTrussMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.32, metalness: 0.5 });
      const bannerTex = createBannerTexture(`APEX MX · ${trackSurface.track.name.toUpperCase()}`, '#f97316', maxAniso);
      const bannerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: bannerTex, roughness: 0.38 });
      const bannerGeo = new THREE.BoxGeometry(trackSurface.track.trackWidthM + 1.8, 1.15, 0.36);

      for (const side of [-1, 1]) {
        const px = side * archHalfSpan;
        const pBase = new THREE.Mesh(pillarBaseGeo, pillarMat);
        pBase.position.set(px, 0.35, 0);
        const pMain = new THREE.Mesh(pillarGeo, pillarMat);
        pMain.position.set(px, 3.25, 0);
        const pCollar = new THREE.Mesh(pillarCollarGeo, accentTrussMat);
        pCollar.position.set(px, 5.2, 0);
        archGroup.add(pBase, pMain, pCollar);
      }
      const topBanner = new THREE.Mesh(bannerGeo, bannerMat);
      topBanner.position.set(0, 5.95, 0);
      archGroup.add(topBanner);
      worldGroup.add(archGroup);
      propsDisposables.push(pillarBaseGeo, pillarGeo, pillarCollarGeo, pillarMat, accentTrussMat, bannerTex, bannerMat, bannerGeo);

      // Instanced Trackside Sculpted Tuff-Block Barriers (beveled foam pads)
      const baleCount = 72;
      const padShape = new THREE.Shape();
      padShape.moveTo(-0.48, -0.28);
      padShape.lineTo(0.48, -0.28);
      padShape.quadraticCurveTo(0.54, 0.0, 0.44, 0.28);
      padShape.lineTo(-0.44, 0.28);
      padShape.quadraticCurveTo(-0.54, 0.0, -0.48, -0.28);
      const baleGeo = new THREE.ExtrudeGeometry(padShape, {
        depth: 0.56,
        bevelEnabled: true,
        bevelThickness: 0.07,
        bevelSize: 0.06,
        bevelSegments: 2,
      });
      baleGeo.center();
      const baleMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65, metalness: 0.06 });
      const baleInst = new THREE.InstancedMesh(baleGeo, baleMat, baleCount);
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();

      for (let i = 0; i < baleCount; i++) {
        const sNorm = i / baleCount;
        const smp = trackSurface.getSampleAtS(sNorm);
        const side = i % 2 === 0 ? 1 : -1;
        const offset = trackSurface.track.trackWidthM * 0.5 + 2.2;
        const bx = smp.x + smp.nx * offset * side;
        const bz = smp.z + smp.nz * offset * side;
        const by = trackSurface.getRawHeightAt(bx, bz).height;
        dummy.position.set(bx, by + 0.3, bz);
        dummy.rotation.set(0, Math.atan2(smp.tx, smp.tz), 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        baleInst.setMatrixAt(i, dummy.matrix);
        tint.set(i % 3 === 0 ? '#ea580c' : i % 3 === 1 ? '#eab308' : '#1e293b');
        baleInst.setColorAt(i, tint);
      }
      baleInst.instanceMatrix.needsUpdate = true;
      if (baleInst.instanceColor) baleInst.instanceColor.needsUpdate = true;
      baleInst.computeBoundingSphere();
      worldGroup.add(baleInst);
      propsDisposables.push(baleGeo, baleMat);

      // Instanced Perimeter 3-Tier Sculpted Pine Trees
      const treeCount = 110;
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.42, 3.6, 8);
      const trunkMat = new THREE.MeshStandardMaterial({ color: '#452c1e', roughness: 0.92 });

      const tier1 = new THREE.ConeGeometry(2.55, 3.4, 9).toNonIndexed();
      tier1.translate(0, -1.6, 0);
      const tier2 = new THREE.ConeGeometry(2.05, 3.2, 9).toNonIndexed();
      tier2.translate(0, 0.3, 0);
      const tier3 = new THREE.ConeGeometry(1.35, 2.8, 9).toNonIndexed();
      tier3.translate(0, 2.1, 0);
      const canopyGeo = mergeGeometries([tier1, tier2, tier3], false) ?? new THREE.ConeGeometry(2.4, 7.2, 8);
      tier1.dispose();
      tier2.dispose();
      tier3.dispose();
      const canopyMat = new THREE.MeshStandardMaterial({ color: '#244b2c', roughness: 0.86 });

      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
      const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);

      let placed = 0;
      let seed = 42;
      const rand = () => {
        seed = (seed * 48271) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      let attempts = 0;
      while (placed < treeCount && attempts < 1200) {
        attempts += 1;
        const angle = rand() * Math.PI * 2;
        const radius = 35 + rand() * 170;
        const tx = Math.cos(angle) * radius;
        const tz = Math.sin(angle) * radius;
        const q = trackSurface.getRawHeightAt(tx, tz);
        if (q.distFromCenter < trackSurface.track.trackWidthM * 0.9 + 5) continue;

        const sc = 0.85 + rand() * 0.55;
        dummy.position.set(tx, q.height + 1.6 * sc, tz);
        dummy.rotation.set((rand() - 0.5) * 0.05, rand() * Math.PI * 2, (rand() - 0.5) * 0.05);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(placed, dummy.matrix);

        dummy.position.set(tx, q.height + 5.3 * sc, tz);
        dummy.updateMatrix();
        canopyInst.setMatrixAt(placed, dummy.matrix);

        const gShift = 0.82 + rand() * 0.36;
        tint.setRGB(0.12 * gShift, 0.28 * gShift, 0.14 * gShift);
        canopyInst.setColorAt(placed, tint);
        placed += 1;
      }
      trunkInst.count = placed;
      canopyInst.count = placed;
      trunkInst.instanceMatrix.needsUpdate = true;
      canopyInst.instanceMatrix.needsUpdate = true;
      if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
      trunkInst.computeBoundingSphere();
      canopyInst.computeBoundingSphere();
      worldGroup.add(trunkInst, canopyInst);
      propsDisposables.push(trunkGeo, trunkMat, canopyGeo, canopyMat);
    };

    rebuildWorld();

    // Player 3D Motocross Bike & Articulated Rider
    let playerRig: BuiltBikeRig = buildMotocrossBikeRig(
      propsRef.current.bikeSetup,
      propsRef.current.riderGear,
      maxAniso,
      isSoftwareGl,
    );
    scene.add(playerRig.root);

    // AI Rival Bikes (5 racers)
    const rivals: RivalState[] = [];
    const rivalBrands = MANUFACTURERS.filter((m) => m.id !== propsRef.current.bikeSetup.brandId).slice(0, 5);
    for (let i = 0; i < rivalBrands.length; i++) {
      const m = rivalBrands[i];
      const rivalSetup: BikeSetupConfig = {
        ...DEFAULT_BIKE_SETUP,
        id: `rival_${m.id}`,
        brandId: m.id,
        plasticsColor: m.plasticsColor,
        rimColor: m.rimColor,
        seatColor: m.seatColor,
        suspensionColor: m.forkAnodize,
      };
      const rivalGear: RiderGearConfig = {
        ...DEFAULT_RIDER_GEAR,
        riderNumber: String((i + 1) * 11),
        helmetColor: m.plasticsColor,
        jerseyColor: m.secondaryColor,
      };
      const rig = buildMotocrossBikeRig(rivalSetup, rivalGear, maxAniso, isSoftwareGl);
      scene.add(rig.root);
      rivals.push({
        rig,
        sNorm: 0.004 + i * 0.0025,
        lap: 1,
        speedBase: 0.0175 + (i % 3) * 0.0014,
        lateralOffset: (i % 2 === 0 ? 1 : -1) * (1.8 + (i % 3) * 0.8),
      });
    }

    // Pooled Dirt Clod Roost Particle System (InstancedMesh, zero GC)
    const PARTICLE_COUNT = 160;
    const particleGeo = new THREE.IcosahedronGeometry(0.095, 0);
    particleGeo.scale(1.25, 0.85, 1.0);
    const particleMat = new THREE.MeshStandardMaterial({
      color: weatherCfg.roostColor,
      roughness: 0.95,
      metalness: 0.0,
    });
    const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_COUNT);
    particleMesh.frustumCulled = false;
    scene.add(particleMesh);

    const particles: ParticleSlot[] = Array.from({ length: PARTICLE_COUNT }, () => ({
      active: false,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.5,
      size: 1,
    }));
    let particleCursor = 0;

    const emitRoostParticle = (x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number) => {
      const slot = particles[particleCursor];
      particleCursor = (particleCursor + 1) % PARTICLE_COUNT;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = vx;
      slot.vy = vy;
      slot.vz = vz;
      slot.life = 0;
      slot.maxLife = 0.45 + Math.random() * 0.35;
      slot.size = size;
    };

    // Garage interactive drag orbit state
    let garageYaw = 0.65;
    let garagePitch = 0.22;
    let isDraggingGarage = false;
    let lastPointerX = 0;
    let lastPointerY = 0;

    const onPointerDown = (e: PointerEvent) => {
      propsRef.current.audioEngine.unlock();
      if (propsRef.current.screenState === 'garage') {
        isDraggingGarage = true;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDraggingGarage) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      garageYaw -= dx * 0.008;
      garagePitch = Math.max(0.05, Math.min(0.85, garagePitch + dy * 0.006));
    };
    const onPointerUp = () => {
      isDraggingGarage = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp viewport sizing
    const resizeObserver = new ResizeObserver(() => {
      if (disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Position bike and hero camera BEFORE initial render so first frame is crisp and never black
    playerRig.root.position.set(startPose.x, startPose.y, startPose.z);
    playerRig.root.rotation.set(0, startPose.yaw, 0);

    const camPos = new THREE.Vector3(
      startPose.x + Math.sin(0.8) * 4.4,
      startPose.y + 1.85,
      startPose.z + Math.cos(0.8) * 4.4,
    );
    const camTarget = new THREE.Vector3(startPose.x, startPose.y + 0.85, startPose.z);
    camera.position.copy(camPos);
    camera.lookAt(camTarget);

    let cameraShakeTrauma = 0;
    let wasAirbornePrev = false;
    let prevCountdownSec = 3;
    let prevGateDropped = false;
    let lastHudEmitTime = 0;
    let finishedNotified = false;
    let orbitAngle = 0;

    let lastTimeMs = performance.now();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const nowFrameMs = performance.now();
      const rawDt = Math.max(0.001, (nowFrameMs - lastTimeMs) / 1000);
      lastTimeMs = nowFrameMs;
      const dt = Math.min(rawDt, 0.25);
      const curProps = propsRef.current;

      // Check track change
      if (prevTrackRef.current !== curProps.trackId) {
        prevTrackRef.current = curProps.trackId;
        trackSurface.setTrack(getTrack(curProps.trackId));
        rebuildWorld();
        const sp = trackSurface.getStartPose();
        bikeController.spawnAt(sp.x, sp.y, sp.z, sp.yaw);
        lapManager.reset(trackSurface.track.defaultLaps, curProps.gameMode);
        finishedNotified = false;
      }

      // Check weather change
      if (prevWeatherRef.current !== curProps.weather) {
        prevWeatherRef.current = curProps.weather;
        const w = WEATHER_CONFIG[curProps.weather];
        (scene.background as THREE.Color).set(w.skyHorizon);
        const nextSkyTex = createSkyDomeTexture(w.skyTop, w.skyHorizon);
        skyMat.map = nextSkyTex;
        skyMat.needsUpdate = true;
        skyTex.dispose();
        skyTex = nextSkyTex;
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.set(w.skyHorizon);
          scene.fog.density = w.fogDensity;
        }
        hemiLight.color.set(w.skyTop);
        sunLight.color.set(w.sunColor);
        sunLight.intensity = w.sunIntensity;
        particleMat.color.set(w.roostColor);
      }

      // Check game mode or reset signal
      if (
        prevModeRef.current !== curProps.gameMode ||
        prevResetRef.current !== curProps.resetSignal
      ) {
        prevModeRef.current = curProps.gameMode;
        prevResetRef.current = curProps.resetSignal;
        const sp = trackSurface.getStartPose();
        bikeController.spawnAt(sp.x, sp.y, sp.z, sp.yaw);
        lapManager.reset(trackSurface.track.defaultLaps, curProps.gameMode);
        for (let i = 0; i < rivals.length; i++) {
          rivals[i].sNorm = 0.004 + i * 0.0025;
          rivals[i].lap = 1;
        }
        prevCountdownSec = 3;
        prevGateDropped = lapManager.gateDropped;
        finishedNotified = false;
      }

      // Check bike/rider customization change
      const setupHash = JSON.stringify(curProps.bikeSetup) + JSON.stringify(curProps.riderGear);
      if (prevSetupHashRef.current !== setupHash) {
        prevSetupHashRef.current = setupHash;
        bikeController.applySetup(curProps.bikeSetup);
        scene.remove(playerRig.root);
        playerRig.dispose();
        playerRig = buildMotocrossBikeRig(curProps.bikeSetup, curProps.riderGear, maxAniso, isSoftwareGl);
        scene.add(playerRig.root);
      }

      if (prevScreenRef.current !== curProps.screenState) {
        prevScreenRef.current = curProps.screenState;
        if (curProps.screenState === 'playing') {
          curProps.inputHub.clearAll();
        }
      }

      if (prevCamCycleRef.current !== curProps.cameraCycleSignal) {
        prevCamCycleRef.current = curProps.cameraCycleSignal;
      }

      // Poll unified input
      const input = curProps.inputHub.poll(curProps.controllerSettings);
      if (input.pauseJustPressed && (curProps.screenState === 'playing' || curProps.screenState === 'paused')) {
        curProps.onPauseToggle();
      }
      if (input.cameraJustPressed && curProps.screenState === 'playing') {
        curProps.onCameraCycle();
      }

      // Active gameplay step
      const showRivals =
        curProps.screenState === 'playing' &&
        (curProps.gameMode === 'championship' || curProps.gameMode === 'career');

      if (curProps.screenState === 'playing') {
        // Sub-step physics at <= 0.033s so real-time countdown and acceleration remain accurate even on software WebGL
        let remainingDt = dt;
        let telemetry = bikeController.getTelemetry(input);
        let raceSnap = lapManager.getSnapshot(1, showRivals ? rivals.length + 1 : 1);

        while (remainingDt > 0.0005) {
          const subDt = Math.min(remainingDt, 0.033);
          remainingDt -= subDt;

          telemetry = bikeController.step(subDt, input, trackSurface, curProps.weather, {
            autoClutch: curProps.controllerSettings.autoClutch,
            autoShift: curProps.controllerSettings.autoShift,
            gateDropped: lapManager.gateDropped,
          });

          const rivalProgress: number[] = [];
          for (const r of rivals) {
            r.rig.root.visible = showRivals;
            if (!showRivals) continue;
            if (lapManager.gateDropped) {
              r.sNorm += r.speedBase * subDt;
              if (r.sNorm >= 1) {
                r.sNorm -= 1;
                r.lap += 1;
              }
            }
            rivalProgress.push((r.lap - 1) + r.sNorm);
          }

          raceSnap = lapManager.step(subDt, telemetry.nearestSNorm, showRivals ? rivalProgress : []);
        }

        // Update AI rival 3D poses once per render frame
        for (const r of rivals) {
          r.rig.root.visible = showRivals;
          if (!showRivals) continue;
          const smp = trackSurface.getSampleAtS(r.sNorm);
          const rx = smp.x + smp.nx * r.lateralOffset;
          const rz = smp.z + smp.nz * r.lateralOffset;
          const ry = trackSurface.getRawHeightAt(rx, rz).height;
          r.rig.root.position.set(rx, ry, rz);
          r.rig.root.rotation.set(0, Math.atan2(smp.tx, smp.tz), -smp.curvature * 5.2);
          r.rig.frontWheelGroup.rotation.x += dt * 22;
          r.rig.rearWheelGroup.rotation.x += dt * 22;
        }

        // Gate drop audio cues
        if (!raceSnap.gateDropped) {
          const ceilSec = Math.ceil(raceSnap.countdownSeconds);
          if (ceilSec < prevCountdownSec && ceilSec >= 1) {
            prevCountdownSec = ceilSec;
            curProps.audioEngine.playGateBeep(false);
          }
        } else if (!prevGateDropped) {
          prevGateDropped = true;
          curProps.audioEngine.playGateBeep(true);
        }

        if (raceSnap.finished && !finishedNotified) {
          finishedNotified = true;
          curProps.onRaceFinish(raceSnap, telemetry);
        }

        // Landing impact shake, audio & haptics
        if (wasAirbornePrev && !telemetry.airborne) {
          const impactMag = Math.min(1, telemetry.frontCompressionNorm);
          if (impactMag > 0.35) {
            cameraShakeTrauma = Math.min(1, cameraShakeTrauma + impactMag * 0.55);
            curProps.audioEngine.playSuspensionThud(impactMag);
            curProps.inputHub.rumble(impactMag * 0.85, 160, curProps.controllerSettings.vibration);
          }
        }
        wasAirbornePrev = telemetry.airborne;

        // Roost particles when spinning rear tire on dirt
        if (curProps.graphicsSettings.particles && !telemetry.airborne && telemetry.roostIntensity > 0.14) {
          const count = telemetry.roostIntensity > 0.55 ? 2 : 1;
          for (let c = 0; c < count; c++) {
            const backX = telemetry.x - Math.sin(telemetry.yaw) * 0.85;
            const backZ = telemetry.z - Math.cos(telemetry.yaw) * 0.85;
            emitRoostParticle(
              backX + (Math.random() - 0.5) * 0.3,
              telemetry.y + 0.18,
              backZ + (Math.random() - 0.5) * 0.3,
              -Math.sin(telemetry.yaw) * (4 + telemetry.roostIntensity * 8) + (Math.random() - 0.5) * 2.5,
              1.6 + telemetry.roostIntensity * 3.8,
              -Math.cos(telemetry.yaw) * (4 + telemetry.roostIntensity * 8) + (Math.random() - 0.5) * 2.5,
              0.8 + telemetry.roostIntensity * 1.4,
            );
          }
        }

        // Audio synth update
        curProps.audioEngine.updateEngine(
          telemetry.rpm,
          input.throttle,
          getEngineClass(curProps.bikeSetup.engineClass),
          !telemetry.crashed,
        );

        // Apply transforms to 3D Bike & Rider Rig
        playerRig.root.position.set(telemetry.x, telemetry.y, telemetry.z);
        _eulerA.set(
          -telemetry.pitch,
          telemetry.yaw + (telemetry.whipAngleDeg * Math.PI) / 180,
          -telemetry.roll,
          'YXZ',
        );
        playerRig.root.quaternion.setFromEuler(_eulerA);

        // Suspension visual compression & wheel spin
        playerRig.chassisGroup.position.y = -(telemetry.rearCompressionNorm * 0.14);
        playerRig.frontAssembly.rotation.y = telemetry.steerAngle;
        playerRig.frontWheelGroup.position.y = -0.68 + telemetry.frontCompressionNorm * 0.22;
        playerRig.frontWheelGroup.rotation.x = telemetry.frontWheelSpin;
        playerRig.rearWheelGroup.rotation.x = telemetry.rearWheelSpin;

        // Rider lean & standing posture
        playerRig.riderGroup.position.z = -0.16 + telemetry.riderLeanY * 0.14;
        playerRig.riderGroup.position.y = 0.81 + (telemetry.speedKmh > 18 ? 0.08 : 0);
        playerRig.riderTorsoGroup.rotation.z = -telemetry.riderLeanX * 0.35 - telemetry.roll * 0.25;
        playerRig.riderTorsoGroup.rotation.x = telemetry.riderLeanY * 0.28;
        playerRig.contactShadow.position.y = telemetry.airborne ? Math.max(-4, -(telemetry.y - trackSurface.getRawHeightAt(telemetry.x, telemetry.z).height) + 0.03) : 0.03;
        playerRig.contactShadow.scale.setScalar(telemetry.airborne ? 0.72 : 1.0);

        // Crash tumble visual
        if (telemetry.crashed) {
          playerRig.chassisGroup.rotation.z = 1.15;
          playerRig.riderGroup.position.y = 0.4;
          playerRig.riderGroup.position.x = 0.55;
        } else {
          playerRig.chassisGroup.rotation.z = 0;
          playerRig.riderGroup.position.x = 0;
        }

        // Hide helmet/head in first-person view so view is unobstructed
        const camMode: CameraMode = curProps.controllerSettings.cameraMode;
        playerRig.riderHeadGroup.visible = camMode !== 'first_person';
        playerRig.riderTorsoGroup.visible = camMode !== 'first_person';

        // Camera Rig with Exponential Damping
        if (camMode === 'first_person') {
          playerRig.firstPersonAnchor.getWorldPosition(_vecA);
          camera.position.copy(_vecA);
          _vecB.set(
            telemetry.x + Math.sin(telemetry.yaw) * 14,
            telemetry.y + 1.1 - Math.sin(telemetry.pitch) * 6,
            telemetry.z + Math.cos(telemetry.yaw) * 14,
          );
          camera.lookAt(_vecB);
          camera.fov = THREE.MathUtils.damp(camera.fov, 74 + Math.min(12, telemetry.speedKmh * 0.12), 8, dt);
          camera.updateProjectionMatrix();
        } else {
          const dist = camMode === 'close_follow' ? 3.55 : 5.4;
          const height = camMode === 'close_follow' ? 1.78 : 2.55;
          const lookAhead = camMode === 'close_follow' ? 4.5 : 5.2;

          _vecA.set(
            telemetry.x - Math.sin(telemetry.yaw) * dist,
            telemetry.y + height,
            telemetry.z - Math.cos(telemetry.yaw) * dist,
          );
          const groundCam = trackSurface.getRawHeightAt(_vecA.x, _vecA.z).height + 0.75;
          if (_vecA.y < groundCam) _vecA.y = groundCam;

          const kPos = 1 - Math.exp(-8.5 * dt);
          camPos.lerp(_vecA, kPos);

          _vecB.set(
            telemetry.x + Math.sin(telemetry.yaw) * lookAhead,
            telemetry.y + 1.15,
            telemetry.z + Math.cos(telemetry.yaw) * lookAhead,
          );
          const kLook = 1 - Math.exp(-10.5 * dt);
          camTarget.lerp(_vecB, kLook);

          camera.position.copy(camPos);
          if (cameraShakeTrauma > 0.005) {
            const shake = cameraShakeTrauma * cameraShakeTrauma * 0.25;
            camera.position.x += (Math.random() - 0.5) * shake;
            camera.position.y += (Math.random() - 0.5) * shake;
            cameraShakeTrauma = Math.max(0, cameraShakeTrauma - dt * 1.9);
          }
          camera.lookAt(camTarget);
          camera.fov = THREE.MathUtils.damp(camera.fov, 60 + Math.min(14, telemetry.speedKmh * 0.13), 6, dt);
          camera.updateProjectionMatrix();
        }

        // Update Shadow Follow around player
        sunLight.position.set(telemetry.x + 65, telemetry.y + 95, telemetry.z + 45);
        sunLight.target.position.set(telemetry.x, telemetry.y, telemetry.z);
        sunLight.target.updateMatrixWorld();

        // Throttle React HUD updates to <= 12Hz
        const nowMs = performance.now();
        if (nowMs - lastHudEmitTime > 85) {
          lastHudEmitTime = nowMs;
          curProps.onHudUpdate({
            telemetry,
            race: raceSnap,
            gamepad: curProps.inputHub.getGamepadStatus(),
          });
        }
      } else {
        // Silence engine when paused / in menus
        curProps.audioEngine.updateEngine(0, 0, getEngineClass(curProps.bikeSetup.engineClass), false);
        for (const r of rivals) r.rig.root.visible = false;

        playerRig.riderHeadGroup.visible = true;
        playerRig.riderTorsoGroup.visible = true;
        playerRig.chassisGroup.rotation.z = 0;
        playerRig.riderGroup.position.set(0, 0.81, -0.16);
        playerRig.frontAssembly.rotation.y = curProps.screenState === 'garage' ? 0.2 : 0;

        if (curProps.screenState === 'garage') {
          const sp = trackSurface.getStartPose();
          playerRig.root.position.set(sp.x, sp.y, sp.z);
          playerRig.root.rotation.set(0, sp.yaw, 0);

          const radius = 3.15;
          const targetCamX = sp.x + Math.sin(garageYaw) * Math.cos(garagePitch) * radius;
          const targetCamY = sp.y + 1.05 + Math.sin(garagePitch) * radius;
          const targetCamZ = sp.z + Math.cos(garageYaw) * Math.cos(garagePitch) * radius;
          _vecA.set(targetCamX, targetCamY, targetCamZ);
          camPos.lerp(_vecA, 1 - Math.exp(-9 * dt));
          _vecB.set(sp.x, sp.y + 0.72, sp.z);
          camTarget.lerp(_vecB, 1 - Math.exp(-9 * dt));
          camera.position.copy(camPos);
          camera.lookAt(camTarget);
          camera.fov = THREE.MathUtils.damp(camera.fov, 46, 8, dt);
          camera.updateProjectionMatrix();
        } else {
          // Title / Tracks / Settings / Paused / Gameover: smooth live camera flyover around starting gate bike
          const sp = trackSurface.getStartPose();
          if (curProps.screenState === 'title') {
            playerRig.root.position.set(sp.x, sp.y, sp.z);
            playerRig.root.rotation.set(0, sp.yaw, 0);
          }
          orbitAngle += dt * 0.22;
          const focusX = playerRig.root.position.x;
          const focusY = playerRig.root.position.y;
          const focusZ = playerRig.root.position.z;
          _vecA.set(
            focusX + Math.sin(orbitAngle + 0.8) * 4.8,
            focusY + 2.1,
            focusZ + Math.cos(orbitAngle + 0.8) * 4.8,
          );
          camPos.lerp(_vecA, 1 - Math.exp(-5 * dt));
          _vecB.set(focusX, focusY + 0.85, focusZ);
          camTarget.lerp(_vecB, 1 - Math.exp(-5 * dt));
          camera.position.copy(camPos);
          camera.lookAt(camTarget);
        }
      }

      // Update Pooled Roost Particles
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        if (!p.active) {
          _vecC.set(0, -100, 0);
          _scaleA.setScalar(0.001);
          _quatA.identity();
          _matA.compose(_vecC, _quatA, _scaleA);
          particleMesh.setMatrixAt(i, _matA);
          continue;
        }
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        p.vy -= 11.5 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const fade = 1 - p.life / p.maxLife;
        _vecC.set(p.x, p.y, p.z);
        _scaleA.setScalar(p.size * fade);
        _eulerA.set(p.life * 7 + i, p.life * 5 + i * 0.7, 0);
        _quatA.setFromEuler(_eulerA);
        _matA.compose(_vecC, _quatA, _scaleA);
        particleMesh.setMatrixAt(i, _matA);
      }
      particleMesh.instanceMatrix.needsUpdate = true;

      skyDome.position.set(camera.position.x, 0, camera.position.z);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      playerRig.dispose();
      for (const r of rivals) r.rig.dispose();
      for (const item of propsDisposables) item.dispose();
      dirtAlbedo.dispose();
      dirtBump.dispose();
      terrainMat.dispose();
      skyTex.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="mx-webgl-viewport"
      className="fixed inset-0 w-full h-full overflow-hidden bg-[#0B0D10]"
    />
  );
}
