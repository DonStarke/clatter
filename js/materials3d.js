// Procedural PBR textures and materials for 3D wooden tray, uniform wooden dice, and gold mark badges

import * as THREE from 'three';

const faceTexCache = new Map();
let cachedFeltTex = null;
let cachedFeltBump = null;
let cachedWoodTex = null;
let cachedWoodBump = null;
let cachedMarkTex = null;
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

function drawWoodBackdrop(ctx, size) {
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

function drawWildBackdrop(ctx, size) {
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#7c3aed');
  g.addColorStop(0.5, '#5b21b6');
  g.addColorStop(1, '#3b0764');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(253, 224, 71, 0.08)' : 'rgba(196, 181, 253, 0.08)';
    ctx.fillRect(x, 0, 1 + Math.random() * 3, size);
  }
}

export function getDieFaceTexture(letter, pts) {
  const key = `${letter}:${pts}`;
  if (faceTexCache.has(key)) return faceTexCache.get(key);

  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const isWild = letter === '?';

  if (isWild) {
    drawWildBackdrop(ctx, size);
  } else {
    drawWoodBackdrop(ctx, size);
  }

  // Carved inner bevel frame
  const pad = 28;
  drawRoundedRect(ctx, pad, pad, size - pad * 2, size - pad * 2, 46);
  ctx.strokeStyle = isWild ? 'rgba(253, 224, 71, 0.72)' : 'rgba(72, 36, 12, 0.45)';
  ctx.lineWidth = 10;
  ctx.stroke();
  drawRoundedRect(ctx, pad + 6, pad + 6, size - (pad + 6) * 2, size - (pad + 6) * 2, 40);
  ctx.strokeStyle = isWild ? 'rgba(233, 213, 255, 0.4)' : 'rgba(255, 232, 190, 0.28)';
  ctx.lineWidth = 4;
  ctx.stroke();

  if (isWild) {
    ctx.font = '900 280px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(30, 10, 60, 0.65)';
    ctx.fillText('?', size * 0.5, size * 0.44 + 10);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('?', size * 0.5, size * 0.44);

    ctx.font = '900 66px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    ctx.fillStyle = '#e9d5ff';
    ctx.fillText('WILD', size * 0.5, size * 0.83);
  } else {
    const ink = '#241105';
    const highlight = 'rgba(255,244,214,0.42)';

    // Main carved letter (scale cleanly for 'QU' digraph so it sits above the point value)
    const isDigraph = String(letter).length > 1;
    const fontSize = isDigraph ? 212 : 286;
    const centerY = isDigraph ? size * 0.46 : size * 0.5;

    ctx.font = `900 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = highlight;
    ctx.fillText(letter, size * 0.5, centerY + 8);
    ctx.fillStyle = ink;
    ctx.fillText(letter, size * 0.5, centerY);

    // Corner Scrabble point value
    ctx.font = '900 84px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = highlight;
    ctx.fillText(String(pts), size - 56, size - 52);
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.86;
    ctx.fillText(String(pts), size - 56, size - 56);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  faceTexCache.set(key, tex);
  return tex;
}

export function createDieBodyMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0xb5743a,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.62,
    metalness: 0.03,
    envMapIntensity: 0.55
  });
}

export function createDieFaceMaterial(texture) {
  return new THREE.MeshStandardMaterial({
    map: texture,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.58,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    envMapIntensity: 0.65
  });
}

export function getMarkBadgeTexture() {
  if (cachedMarkTex) return cachedMarkTex;
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // Bright gold-rimmed star emblem for required marked dice
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 54, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(size * 0.42, size * 0.36, 6, size / 2, size / 2, 54);
  g.addColorStop(0, '#fef08a');
  g.addColorStop(0.55, '#f59e0b');
  g.addColorStop(1, '#b45309');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#fffbeb';
  ctx.stroke();

  // Crisp dark star icon
  ctx.font = '900 72px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#291502';
  ctx.fillText('★', size / 2, size / 2 + 4);

  cachedMarkTex = new THREE.CanvasTexture(c);
  cachedMarkTex.colorSpace = THREE.SRGBColorSpace;
  return cachedMarkTex;
}
