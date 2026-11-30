import * as THREE from 'three';
import type { GraphicsKit } from './BikeMeshBuilder';

function makePrng(initialSeed: number): () => number {
  let seed = initialSeed;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export function createDirtAlbedoAndBump(maxAniso: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  actx.fillStyle = '#c4b19d';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rand = makePrng(1337);

  // Soft large soil mottling
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 44;
    const shade = Math.floor(172 + rand() * 58);
    const grad = actx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, `rgba(${shade}, ${Math.floor(shade * 0.9)}, ${Math.floor(shade * 0.78)}, 0.24)`);
    grad.addColorStop(1, 'rgba(180, 160, 140, 0)');
    actx.fillStyle = grad;
    actx.beginPath();
    actx.arc(x, y, r, 0, Math.PI * 2);
    actx.fill();

    const bShade = Math.floor(105 + rand() * 50);
    const bGrad = bctx.createRadialGradient(x, y, 2, x, y, r);
    bGrad.addColorStop(0, `rgba(${bShade}, ${bShade}, ${bShade}, 0.22)`);
    bGrad.addColorStop(1, 'rgba(128,128,128,0)');
    bctx.fillStyle = bGrad;
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  // Fine grit, clods, pebbles, and soil grain
  for (let i = 0; i < 9500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.7 + rand() * 2.8;
    const shade = Math.floor(138 + rand() * 102);
    actx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.91)}, ${Math.floor(shade * 0.81)})`;
    actx.beginPath();
    actx.arc(x, y, r, 0, Math.PI * 2);
    actx.fill();

    const bShade = Math.floor(58 + rand() * 165);
    bctx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  // Flowing tire ruts & knobby tread impressions
  for (let g = 0; g < 26; g++) {
    const gx = (g / 26) * size + (rand() - 0.5) * 10;
    const width = 2.5 + rand() * 3.5;
    actx.strokeStyle = 'rgba(58, 40, 26, 0.14)';
    actx.lineWidth = width;
    actx.beginPath();
    actx.moveTo(gx, 0);
    actx.bezierCurveTo(
      gx + (rand() - 0.5) * 18,
      size * 0.33,
      gx + (rand() - 0.5) * 18,
      size * 0.66,
      gx + (rand() - 0.5) * 8,
      size,
    );
    actx.stroke();

    bctx.strokeStyle = 'rgba(42, 42, 42, 0.28)';
    bctx.lineWidth = width;
    bctx.beginPath();
    bctx.moveTo(gx, 0);
    bctx.lineTo(gx + (rand() - 0.5) * 8, size);
    bctx.stroke();

    // Knobby bite marks along groove
    for (let y = 6; y < size; y += 16) {
      bctx.fillStyle = 'rgba(205, 205, 205, 0.24)';
      bctx.fillRect(gx - width * 0.8, y, width * 1.6, 5);
    }
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(64, 64);
  albedo.anisotropy = maxAniso;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(64, 64);
  bump.anisotropy = maxAniso;

  return { albedo, bump };
}

export function createTireTreadTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#202024';
  ctx.fillRect(0, 0, w, h);

  // Sidewall radial ribbing (top & bottom bands of V coordinate)
  ctx.strokeStyle = '#383840';
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 4, 42);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + 4, h - 42);
    ctx.stroke();
  }

  // Staggered MX paddle & side-biter knobby blocks
  for (let x = 8; x < w; x += 28) {
    // Center paddle lug
    ctx.fillStyle = '#d4d4d8';
    ctx.beginPath();
    ctx.roundRect(x, 108, 16, 40, 3);
    ctx.fill();

    // Intermediate angled lugs
    ctx.fillStyle = '#a1a1aa';
    ctx.beginPath();
    ctx.roundRect((x + 12) % (w - 18), 68, 14, 24, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect((x + 12) % (w - 18), 164, 14, 24, 3);
    ctx.fill();

    // Outer shoulder side-biters
    ctx.fillStyle = '#71717a';
    ctx.beginPath();
    ctx.roundRect(x + 2, 42, 14, 18, 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x + 2, 196, 14, 18, 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createSeatGripperTextures(
  seatColor: string,
  maxAniso: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const w = 256;
  const h = 512;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = w;
  mapCanvas.height = h;
  const mctx = mapCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d')!;

  mctx.fillStyle = seatColor;
  mctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#777777';
  bctx.fillRect(0, 0, w, h);

  // Subtle gripper diamond micro-grain
  const rand = makePrng(901);
  for (let i = 0; i < 3500; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const v = Math.floor(95 + rand() * 80);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(x, y, 2, 2);
  }

  // Horizontal MX traction ribs along seat length
  for (let y = 36; y < h - 36; y += 34) {
    mctx.fillStyle = 'rgba(0,0,0,0.22)';
    mctx.fillRect(28, y, w - 56, 9);
    mctx.fillStyle = 'rgba(255,255,255,0.08)';
    mctx.fillRect(28, y + 9, w - 56, 3);

    bctx.fillStyle = '#ffffff';
    bctx.fillRect(26, y, w - 52, 10);
    bctx.fillStyle = '#2a2a2a';
    bctx.fillRect(26, y + 10, w - 52, 4);
  }

  // Side stitched seam lines
  mctx.strokeStyle = 'rgba(255,255,255,0.22)';
  mctx.setLineDash([5, 5]);
  mctx.lineWidth = 2;
  mctx.beginPath();
  mctx.moveTo(22, 16);
  mctx.lineTo(22, h - 16);
  mctx.moveTo(w - 22, 16);
  mctx.lineTo(w - 22, h - 16);
  mctx.stroke();

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

export function createShroudGraphicsTexture(
  brandName: string,
  riderNumber: string,
  primaryColor: string,
  accentColor: string,
  kit: GraphicsKit,
  maxAniso: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryColor;
  ctx.fillRect(0, 0, size, size);

  // Subtle carbon lower-edge inlay
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(0, size * 0.72);
  ctx.lineTo(size, size * 0.56);
  ctx.lineTo(size, size);
  ctx.lineTo(0, size);
  ctx.closePath();
  ctx.fill();

  // Dynamic diagonal factory team slashes
  if (kit === 'factory_team' || kit === 'carbon_pro' || kit === 'stealth_matte') {
    ctx.fillStyle = kit === 'stealth_matte' ? '#334155' : kit === 'carbon_pro' ? '#52525b' : accentColor;
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.lineTo(210, 0);
    ctx.lineTo(440, size);
    ctx.lineTo(270, size);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = kit === 'stealth_matte' ? '#94a3b8' : '#ffffff';
    ctx.beginPath();
    ctx.moveTo(218, 0);
    ctx.lineTo(255, 0);
    ctx.lineTo(485, size);
    ctx.lineTo(448, size);
    ctx.closePath();
    ctx.fill();
  } else if (kit === 'retro_90s') {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 70, size, 48);
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 128, size, 32);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 170, size, 24);
  } else {
    ctx.fillStyle = '#06b6d4';
    ctx.beginPath();
    ctx.moveTo(0, 120);
    ctx.lineTo(size, 40);
    ctx.lineTo(size, 160);
    ctx.lineTo(0, 240);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, 260);
    ctx.lineTo(size, 180);
    ctx.lineTo(size, 230);
    ctx.lineTo(0, 310);
    ctx.closePath();
    ctx.fill();
  }

  // Perforated radiator air-intake louver graphic
  ctx.fillStyle = 'rgba(15,23,42,0.75)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.roundRect(65 + i * 26, 220 + i * 14, 16, 84, 6);
    ctx.fill();
  }

  // Brand racing watermark & small rider tag
  ctx.save();
  ctx.translate(290, 250);
  ctx.rotate(-0.34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 900 44px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(brandName.toUpperCase(), 0, 0);
  ctx.fillStyle = accentColor;
  ctx.font = 'bold 26px "Chakra Petch", sans-serif';
  ctx.fillText(`FACTORY RACING #${riderNumber || '23'}`, 0, 34);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createNumberPlateTexture(
  riderNumber: string,
  baseColor: string,
  accentColor: string,
  kit: GraphicsKit,
  maxAniso: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  // Graphics kit geometric accents
  ctx.fillStyle = accentColor;
  if (kit === 'factory_team') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(290, 0);
    ctx.lineTo(90, size);
    ctx.lineTo(0, size);
    ctx.closePath();
    ctx.fill();
  } else if (kit === 'retro_90s') {
    ctx.fillRect(0, 38, size, 40);
    ctx.fillRect(0, size - 78, size, 40);
  } else if (kit === 'neon_sprint') {
    ctx.fillStyle = '#06B6D4';
    ctx.fillRect(0, 0, size, 52);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(0, size - 52, size, 52);
  } else {
    ctx.fillStyle = '#27272a';
    ctx.fillRect(0, 0, size, 46);
  }

  // Stadium number shield
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.roundRect(62, 92, 388, 328, 44);
  ctx.fill();

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 12;
  ctx.stroke();

  // Inner pinstripe
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(78, 108, 356, 296, 32);
  ctx.stroke();

  // Top sponsor header band inside plate
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(140, 110, 232, 34);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 20px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('APEX FACTORY MX', 256, 128);

  // Crisp race number
  ctx.fillStyle = '#0F172A';
  ctx.font = 'italic 900 212px "Chakra Petch", sans-serif';
  ctx.fillText(riderNumber || '23', 252, 286);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCarbonTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#111114';
  ctx.fillRect(0, 0, size, size);

  // 2x2 diagonal carbon twill weave
  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      const shift = ((x / 8 + y / 8) % 2) === 0;
      ctx.fillStyle = shift ? '#27272e' : '#18181d';
      ctx.fillRect(x, y, 7, 4);
      ctx.fillStyle = shift ? '#18181d' : '#2e2e36';
      ctx.fillRect(x, y + 4, 4, 4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createMetalBrushedTextures(maxAniso: number): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#484848';
  rctx.fillRect(0, 0, size, size);

  const rand = makePrng(31415);
  for (let y = 0; y < size; y += 2) {
    const shade = Math.floor(110 + rand() * 44);
    bctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    bctx.fillRect(0, y, size, 1 + Math.floor(rand() * 1.5));

    const rShade = Math.floor(55 + rand() * 45);
    rctx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
    rctx.fillRect(0, y, size, 1.5);
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.anisotropy = maxAniso;

  return { bumpMap, roughnessMap };
}

export function createWaveRotorAlphaTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  // Petal wave outer contour
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  const petals = 12;
  for (let i = 0; i <= 180; i++) {
    const a = (i / 180) * Math.PI * 2;
    const r = 114 + Math.sin(a * petals) * 8;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();

  // Cut out inner carrier gap & drilled cooling holes
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.fill();

  // Carrier spokes kept solid white
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 14;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24);
    ctx.lineTo(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62);
    ctx.stroke();
  }

  // Center axle clearance
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fill();

  // Cooling vent perforations around braking track
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    for (const r of [76, 92, 104]) {
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a + r * 0.015) * r, cy + Math.sin(a + r * 0.015) * r, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createRiderJerseyTexture(
  jerseyColor: string,
  accentColor: string,
  riderNumber: string,
  riderName: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = jerseyColor;
  ctx.fillRect(0, 0, size, size);

  // Shoulder & chest athletic racing stripes
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(0, 40);
  ctx.lineTo(size, 140);
  ctx.lineTo(size, 210);
  ctx.lineTo(0, 110);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(0, 115);
  ctx.lineTo(size, 215);
  ctx.lineTo(size, 232);
  ctx.lineTo(0, 132);
  ctx.closePath();
  ctx.fill();

  // Ventilated mesh micro-dots
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 16; y < size; y += 14) {
    for (let x = 16; x < size; x += 14) {
      ctx.fillRect(x, y, 3, 3);
    }
  }

  // Back/chest rider number & name block
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 8;
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cleanName = (riderName || 'APEX').toUpperCase().slice(0, 10);
  ctx.strokeText(cleanName, 256, 200);
  ctx.fillText(cleanName, 256, 200);

  ctx.font = 'italic 900 154px "Chakra Petch", sans-serif';
  ctx.strokeText(riderNumber || '23', 256, 330);
  ctx.fillText(riderNumber || '23', 256, 330);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createSkyDomeTexture(skyTop: string, skyHorizon: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, skyTop);
  grad.addColorStop(0.42, skyTop);
  grad.addColorStop(0.55, skyHorizon);
  grad.addColorStop(1.0, skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export function createBannerTexture(label: string, accent: string, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle checkered racing end-caps
  ctx.fillStyle = '#1e293b';
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 96; x += 32) {
      if ((x / 32 + y / 32) % 2 === 0) {
        ctx.fillRect(x, y, 32, 32);
        ctx.fillRect(1024 - 96 + x, y, 32, 32);
      }
    }
  }

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 1024, 24);
  ctx.fillRect(0, 232, 1024, 24);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'italic 900 84px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 512, 130);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}
