// Procedural PBR textures and materials for 3D wooden tray and beveled dice

import * as THREE from 'three';

const faceTexCache = new Map();
let cachedFeltTex = null;
let cachedFeltBump = null;
let cachedWoodTex = null;
let cachedWoodBump = null;
let cachedLockTex = null;
let cachedEnvMap = null;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function createStudioEnvMap(renderer) {
  if (cachedEnvMap) return cachedEnvMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x162220);

  // Overhead warm softbox
  const topPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: 0xfff5e0 })
  );
  topPanel.position.set(0, 7, 0);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);

  // Cool side fill panel
  const leftPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 8),
    new THREE.MeshBasicMaterial({ color: 0x93c5fd })
  );
  leftPanel.position.set(-7, 3, 2);
  leftPanel.rotation.y = Math.PI / 2;
  envScene.add(leftPanel);

  // Warm rim accent panel
  const rightPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfde68a })
  );
  rightPanel.position.set(7, 3.5, -2);
  rightPanel.rotation.y = -Math.PI / 2;
  envScene.add(rightPanel);

  // Deep felt bounce floor
  const floorPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({ color: 0x0d3326 })
  );
  floorPanel.position.set(0, -5, 0);
  floorPanel.rotation.x = -Math.PI / 2;
  envScene.add(floorPanel);

  const rt = pmrem.fromScene(envScene, 0.04);
  cachedEnvMap = rt.texture;
  pmrem.dispose();
  return cachedEnvMap;
}

export function getFeltTextures() {
  if (cachedFeltTex && cachedFeltBump) {
    return { map: cachedFeltTex, bumpMap: cachedFeltBump };
  }
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');

  // Rich emerald baize base
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.42, 20, size * 0.5, size * 0.5, size * 0.72);
  grad.addColorStop(0, '#1f5c46');
  grad.addColorStop(0.65, '#133e2f');
  grad.addColorStop(1, '#092118');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const bc = makeCanvas(size, size);
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle woven felt fibers
  const img = ctx.getImageData(0, 0, size, size);
  const bimg = bctx.getImageData(0, 0, size, size);
  const d = img.data;
  const bd = bimg.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 18;
    d[i] = Math.max(0, Math.min(255, d[i] + n * 0.7));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.8));

    const bv = Math.max(0, Math.min(255, 128 + (Math.random() - 0.5) * 90));
    bd[i] = bd[i + 1] = bd[i + 2] = bv;
  }
  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bimg, 0, 0);

  cachedFeltTex = new THREE.CanvasTexture(c);
  cachedFeltTex.colorSpace = THREE.SRGBColorSpace;
  cachedFeltTex.anisotropy = 4;

  cachedFeltBump = new THREE.CanvasTexture(bc);
  cachedFeltBump.wrapS = cachedFeltBump.wrapT = THREE.RepeatWrapping;
  cachedFeltBump.repeat.set(3, 3);

  return { map: cachedFeltTex, bumpMap: cachedFeltBump };
}

export function getWoodTextures() {
  if (cachedWoodTex && cachedWoodBump) {
    return { map: cachedWoodTex, bumpMap: cachedWoodBump };
  }
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const bc = makeCanvas(size, size);
  const bctx = bc.getContext('2d');

  ctx.fillStyle = '#4a2915';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Flowing walnut wood grain bands
  for (let y = 0; y < size; y++) {
    const wave = Math.sin(y * 0.09) * 0.5 + Math.sin(y * 0.27) * 0.3 + (Math.random() - 0.5) * 0.22;
    const tone = wave * 24;
    const r = Math.max(0, Math.min(255, 86 + tone * 1.1));
    const g = Math.max(0, Math.min(255, 48 + tone * 0.7));
    const b = Math.max(0, Math.min(255, 25 + tone * 0.45));
    ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
    ctx.fillRect(0, y, size, 1);

    const bv = Math.max(0, Math.min(255, 128 + wave * 38));
    bctx.fillStyle = `rgb(${bv | 0},${bv | 0},${bv | 0})`;
    bctx.fillRect(0, y, size, 1);
  }

  // Fine pore streaks
  ctx.globalAlpha = 0.14;
  for (let i = 0; i < 160; i++) {
    const y = Math.random() * size;
    const h = 1 + Math.random() * 2;
    ctx.fillStyle = Math.random() > 0.45 ? '#261308' : '#7b4927';
    ctx.fillRect(0, y, size, h);
  }
  ctx.globalAlpha = 1;

  cachedWoodTex = new THREE.CanvasTexture(c);
  cachedWoodTex.colorSpace = THREE.SRGBColorSpace;
  cachedWoodTex.wrapS = cachedWoodTex.wrapT = THREE.RepeatWrapping;
  cachedWoodTex.anisotropy = 4;

  cachedWoodBump = new THREE.CanvasTexture(bc);
  cachedWoodBump.wrapS = cachedWoodBump.wrapT = THREE.RepeatWrapping;

  return { map: cachedWoodTex, bumpMap: cachedWoodBump };
}

function drawMaterialBackdrop(ctx, size, material) {
  if (material === 'ivory') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#fffdf6');
    g.addColorStop(0.55, '#f0e5cc');
    g.addColorStop(1, '#d9c69e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(170, 146, 98, 0.14)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      const y = i * 24 + Math.random() * 8;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.35, y - 16, size * 0.65, y + 18, size, y - 6);
      ctx.stroke();
    }
    return;
  }

  if (material === 'brass') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#ffea9d');
    g.addColorStop(0.5, '#d6992e');
    g.addColorStop(1, '#8c5a10');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 180; i++) {
      const y = Math.random() * size;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,248,210,0.12)' : 'rgba(70,42,4,0.1)';
      ctx.fillRect(0, y, size, 1 + Math.random() * 1.5);
    }
    return;
  }

  if (material === 'glass') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#e6f9ff');
    g.addColorStop(0.45, '#7de0f7');
    g.addColorStop(1, '#1498c9');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    // Crisp specular diagonal streak
    const s = ctx.createLinearGradient(0, 0, size * 0.75, size * 0.75);
    s.addColorStop(0, 'rgba(255,255,255,0.45)');
    s.addColorStop(0.4, 'rgba(255,255,255,0.08)');
    s.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = s;
    ctx.fillRect(0, 0, size, size);
    return;
  }

  if (material === 'magnet') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#4b5563');
    g.addColorStop(0.5, '#1f2937');
    g.addColorStop(1, '#111827');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 140; i++) {
      const y = Math.random() * size;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, y, size, 1.5);
    }
    return;
  }

  // Default: rich warm carved wood
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#e3b57c');
  g.addColorStop(0.48, '#c28344');
  g.addColorStop(1, '#915624');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 140; i++) {
    const x = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.45 ? 'rgba(72, 36, 12, 0.11)' : 'rgba(255, 228, 184, 0.1)';
    ctx.fillRect(x, 0, 1 + Math.random() * 3.5, size);
  }
}

export function getDieFaceTexture(material, letter, pts) {
  const key = `${material}:${letter}:${pts}`;
  if (faceTexCache.has(key)) return faceTexCache.get(key);

  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');

  drawMaterialBackdrop(ctx, size, material);

  // Carved inner bevel frame
  const pad = 28;
  drawRoundedRect(ctx, pad, pad, size - pad * 2, size - pad * 2, 46);
  if (material === 'magnet') {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.78)';
    ctx.lineWidth = 10;
    ctx.stroke();
    drawRoundedRect(ctx, pad + 8, pad + 8, size - (pad + 8) * 2, size - (pad + 8) * 2, 38);
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.42)';
    ctx.lineWidth = 4;
    ctx.stroke();
  } else if (material === 'ivory') {
    ctx.strokeStyle = 'rgba(184, 150, 64, 0.55)';
    ctx.lineWidth = 8;
    ctx.stroke();
  } else if (material === 'brass') {
    ctx.strokeStyle = 'rgba(255, 245, 198, 0.65)';
    ctx.lineWidth = 8;
    ctx.stroke();
  } else if (material === 'glass') {
    ctx.strokeStyle = 'rgba(240, 249, 255, 0.75)';
    ctx.lineWidth = 8;
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(72, 36, 12, 0.45)';
    ctx.lineWidth = 10;
    ctx.stroke();
    drawRoundedRect(ctx, pad + 6, pad + 6, size - (pad + 6) * 2, size - (pad + 6) * 2, 40);
    ctx.strokeStyle = 'rgba(255, 232, 190, 0.28)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Color palette for letter + point value
  const ink =
    material === 'magnet' ? '#f8fafc' :
    material === 'glass'  ? '#062c47' :
    material === 'brass'  ? '#211202' :
    material === 'ivory'  ? '#2b1e0f' :
                            '#241105';

  const highlight =
    material === 'magnet' ? 'rgba(0,0,0,0.65)' :
    material === 'glass'  ? 'rgba(255,255,255,0.65)' :
                            'rgba(255,244,214,0.42)';

  // Main letter (carved engraving feel)
  ctx.font = '900 286px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = highlight;
  ctx.fillText(letter, size * 0.5, size * 0.5 + 8);
  ctx.fillStyle = ink;
  ctx.fillText(letter, size * 0.5, size * 0.5);

  // Corner point value
  ctx.font = '900 84px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = highlight;
  ctx.fillText(String(pts), size - 60, size - 56);
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.86;
  ctx.fillText(String(pts), size - 60, size - 60);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  faceTexCache.set(key, tex);
  return tex;
}

export function createDieBodyMaterial(material) {
  switch (material) {
    case 'ivory':
      return new THREE.MeshPhysicalMaterial({
        color: 0xf1e7ce,
        roughness: 0.28,
        metalness: 0.04,
        clearcoat: 0.55,
        clearcoatRoughness: 0.16,
        envMapIntensity: 0.9
      });
    case 'brass':
      return new THREE.MeshStandardMaterial({
        color: 0xd99e32,
        roughness: 0.26,
        metalness: 0.86,
        envMapIntensity: 1.25
      });
    case 'glass':
      return new THREE.MeshPhysicalMaterial({
        color: 0x67e8f9,
        roughness: 0.09,
        metalness: 0.04,
        transparent: true,
        opacity: 0.78,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        ior: 1.48,
        reflectivity: 0.95,
        envMapIntensity: 1.35
      });
    case 'magnet':
      return new THREE.MeshStandardMaterial({
        color: 0x26303d,
        roughness: 0.34,
        metalness: 0.72,
        envMapIntensity: 1.15
      });
    default: // wood
      return new THREE.MeshStandardMaterial({
        color: 0xb5743a,
        roughness: 0.62,
        metalness: 0.03,
        envMapIntensity: 0.55
      });
  }
}

export function createDieFaceMaterial(material, texture) {
  const isGlass = material === 'glass';
  const isBrass = material === 'brass';
  const isMagnet = material === 'magnet';
  return new THREE.MeshStandardMaterial({
    map: texture,
    roughness: isGlass ? 0.14 : isBrass ? 0.28 : isMagnet ? 0.36 : material === 'ivory' ? 0.3 : 0.58,
    metalness: isBrass ? 0.78 : isMagnet ? 0.45 : 0.04,
    transparent: isGlass,
    opacity: isGlass ? 0.92 : 1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    envMapIntensity: isBrass || isGlass ? 1.15 : 0.65
  });
}

export function getLockBadgeTexture() {
  if (cachedLockTex) return cachedLockTex;
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // Dark gold-rimmed badge circle
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 54, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#facc15';
  ctx.stroke();

  // Crisp padlock icon
  ctx.font = '700 62px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🔒', size / 2, size / 2 + 4);

  cachedLockTex = new THREE.CanvasTexture(c);
  cachedLockTex.colorSpace = THREE.SRGBColorSpace;
  return cachedLockTex;
}
