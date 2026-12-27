// CSS 3D solid wooden dice DOM creation and bouncy tray physics loop

import { LETTER_PTS, MAT_META, FACE_ROT } from './constants.js';
import { state, elTray } from './state.js';
import { sfx } from './audio.js';
import { renderRack } from './scoring.js';
import { updateHUD } from './ui.js';

export let physicsList = []; // { die, el, cubeEl, shadowEl, x, y, z, vx, vy, vz, rx, ry, rz, vrx, vry, vrz, targetRx, targetRy, targetRz, settled }
let lastTs = 0;
let lastClackTs = 0;

// Subtle unit normals for faces 0..5 in cube local space (matches .face-0..5)
const FACE_NORMALS = [
  [0, 0, 1],   // 0: Front
  [0, 0, -1],  // 1: Back
  [1, 0, 0],   // 2: Right
  [-1, 0, 0],  // 3: Left
  [0, -1, 0],  // 4: Top
  [0, 1, 0]    // 5: Bottom
];

export function buildDieDOM(die) {
  const meta = MAT_META[die.material] || MAT_META.wood;

  const shadowEl = document.createElement('div');
  shadowEl.className = 'die-shadow';

  const slot = document.createElement('div');
  slot.className = 'die-slot';
  slot.dataset.id = die.id;

  const ring = document.createElement('div');
  ring.className = 'die-ring';

  const lockBadge = document.createElement('div');
  lockBadge.className = 'die-lock-badge';
  lockBadge.textContent = '🔒';

  const cube = document.createElement('div');
  cube.className = 'cube';

  // Solid inner core planes so no hollow gaps ever appear through seams
  const coreClass = `core-${die.material || 'wood'}`;
  ['cube-core-x', 'cube-core-y', 'cube-core-z'].forEach(cls => {
    const core = document.createElement('div');
    core.className = `cube-core ${cls} ${coreClass}`;
    cube.appendChild(core);
  });

  const shadeEls = [];
  for (let f = 0; f < 6; f++) {
    const face = document.createElement('div');
    const letter = die.faces[f];
    face.className = `face face-${f} ${meta.css}`;

    const shade = document.createElement('div');
    shade.className = 'face-shade';
    face.appendChild(shade);
    shadeEls.push(shade);

    const ltr = document.createElement('span');
    ltr.className = 'face-letter';
    ltr.textContent = letter;
    face.appendChild(ltr);

    const pts = document.createElement('span');
    pts.className = 'face-pts';
    pts.textContent = LETTER_PTS[letter] || 1;
    face.appendChild(pts);

    cube.appendChild(face);
  }

  slot.appendChild(cube);
  slot.appendChild(ring);
  slot.appendChild(lockBadge);

  elTray.appendChild(shadowEl);
  elTray.appendChild(slot);

  return { slot, cube, shadowEl, shadeEls };
}

export function getTrayBounds() {
  const w = Math.max(240, elTray.clientWidth);
  const h = Math.max(220, elTray.clientHeight);
  return { w, h, pad: 18, size: 56 };
}

function updateFaceShading(p) {
  if (!p.shadeEls) return;
  const rx = p.rx * Math.PI / 180;
  const ry = p.ry * Math.PI / 180;
  const cosX = Math.cos(rx), sinX = Math.sin(rx);
  const cosY = Math.cos(ry), sinY = Math.sin(ry);

  // Overhead light slightly top-left
  const lx = -0.32, ly = -0.45, lz = 0.83;

  for (let f = 0; f < 6; f++) {
    let [nx, ny, nz] = FACE_NORMALS[f];
    // Rotate around Y then X (matches CSS rotateX(...) rotateY(...) order)
    const x1 = nx * cosY + nz * sinY;
    const z1 = -nx * sinY + nz * cosY;
    const y2 = ny * cosX - z1 * sinX;
    const z2 = ny * sinX + z1 * cosX;

    const dot = x1 * lx + y2 * ly + z2 * lz;
    // Map dot [-1..1] to subtle darkening on angled side faces
    const dark = Math.max(0, Math.min(0.46, (0.72 - dot) * 0.42));
    p.shadeEls[f].style.background = `rgba(18, 10, 4, ${dark.toFixed(2)})`;
  }
}

export function applyDieTransform(p) {
  const shadowScale = 1.02 + p.z * 0.0024;
  const shadowOpacity = Math.max(0.2, 0.62 - p.z * 0.003);
  p.shadowEl.style.transform = `translate3d(${(p.x + 2 + p.z * 0.16).toFixed(1)}px, ${(p.y + 7 + p.z * 0.2).toFixed(1)}px, 0) scale(${shadowScale.toFixed(2)})`;
  p.shadowEl.style.opacity = shadowOpacity.toFixed(2);
  p.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, ${p.z.toFixed(1)}px)`;
  p.cubeEl.style.transform = `rotateX(${p.rx.toFixed(1)}deg) rotateY(${p.ry.toFixed(1)}deg) rotateZ(${p.rz.toFixed(1)}deg)`;
  updateFaceShading(p);
}

export function syncDieClasses() {
  physicsList.forEach(p => {
    p.el.classList.toggle('is-locked', p.die.locked);
    p.el.classList.toggle('in-rack', p.die.inRack);
    p.el.classList.toggle('is-shattered', p.die.shattered);
    p.shadowEl.style.display = p.die.shattered ? 'none' : 'block';
  });
}

export function rebuildTrayDice() {
  elTray.querySelectorAll('.die-slot, .die-shadow').forEach(n => n.remove());
  const { w, h, size } = getTrayBounds();
  physicsList = [];

  // Arrange in neat starting grid (3 top, 4 bottom)
  const cols = [0.22, 0.5, 0.78, 0.2, 0.4, 0.6, 0.8];
  const rows = [0.34, 0.34, 0.34, 0.68, 0.68, 0.68, 0.68];

  state.hand.forEach((die, i) => {
    if (die.shattered) return;
    const { slot, cube, shadowEl, shadeEls } = buildDieDOM(die);
    const x = Math.max(12, Math.min(w - size - 12, cols[i % 7] * w - size / 2));
    const y = Math.max(16, Math.min(h - size - 16, rows[i % 7] * h - size / 2));
    const target = FACE_ROT[die.topFace];
    const yaw = ((i * 37) % 15) - 7;
    const p = {
      die, el: slot, cubeEl: cube, shadowEl, shadeEls,
      x, y, z: 0,
      vx: 0, vy: 0, vz: 0,
      rx: target.rx, ry: target.ry, rz: yaw,
      vrx: 0, vry: 0, vrz: 0,
      targetRx: target.rx, targetRy: target.ry, targetRz: yaw,
      settled: true
    };
    applyDieTransform(p);
    physicsList.push(p);
  });
  syncDieClasses();
}

export function triggerPhysicsRoll(onlyUnlocked = true) {
  const { w, h, size } = getTrayBounds();
  state.isRolling = true;
  let rollCount = 0;

  physicsList.forEach(p => {
    if (p.die.shattered) return;
    if (onlyUnlocked && p.die.locked) return;
    rollCount++;
    p.die.inRack = false;
    p.die.topFace = Math.floor(Math.random() * 6);
    const target = FACE_ROT[p.die.topFace];
    // Slight natural resting yaw so dice feel hand-tossed, never rigidly aligned
    const yaw = (Math.random() - 0.5) * 18;
    p.targetRx = target.rx;
    p.targetRy = target.ry;
    p.targetRz = yaw;
    p.settled = false;

    // Launch upward with bouncy tumble
    p.z = 30 + Math.random() * 38;
    p.vz = 175 + Math.random() * 145;
    const angle = Math.random() * Math.PI * 2;
    const speed = 165 + Math.random() * 215;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed;
    p.vrx = (Math.random() > 0.5 ? 1 : -1) * (580 + Math.random() * 440);
    p.vry = (Math.random() > 0.5 ? 1 : -1) * (580 + Math.random() * 440);
    p.vrz = (Math.random() - 0.5) * 340;
    p.x = Math.max(16, Math.min(w - size - 16, p.x));
    p.y = Math.max(20, Math.min(h - size - 20, p.y));
  });

  if (rollCount > 0) sfx.playRattle(rollCount);

  state.rackIds = [];
  state.selectedRackId = null;
  syncDieClasses();
  renderRack();
  updateHUD();

  if (rollCount === 0) {
    state.isRolling = false;
  }
}

export function physicsStep(ts) {
  if (!lastTs) lastTs = ts;
  const dt = Math.min(0.032, (ts - lastTs) / 1000);
  lastTs = ts;

  const { w, h, pad, size } = getTrayBounds();
  let movingCount = 0;

  for (let i = 0; i < physicsList.length; i++) {
    const p = physicsList[i];
    if (p.settled || p.die.shattered) continue;
    movingCount++;

    // Gravity on Z axis
    p.vz -= 980 * dt;
    p.z += p.vz * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Tray floor bounce
    if (p.z <= 0) {
      p.z = 0;
      if (Math.abs(p.vz) > 90) {
        sfx.playBounce(p.die.material, Math.abs(p.vz) / 340);
        p.vz = -p.vz * 0.46;
        p.vx *= 0.8;
        p.vy *= 0.8;
        p.vrx *= 0.7;
        p.vry *= 0.7;
        p.vrz *= 0.65;
      } else {
        p.vz = 0;
        p.vx *= 0.84;
        p.vy *= 0.84;
      }
    }

    // Wall bounces
    if (p.x < pad) {
      p.x = pad; p.vx = Math.abs(p.vx) * 0.64;
      sfx.playBounce(p.die.material, Math.min(0.75, Math.abs(p.vx) / 260));
    } else if (p.x > w - size - pad) {
      p.x = w - size - pad; p.vx = -Math.abs(p.vx) * 0.64;
      sfx.playBounce(p.die.material, Math.min(0.75, Math.abs(p.vx) / 260));
    }
    if (p.y < pad) {
      p.y = pad; p.vy = Math.abs(p.vy) * 0.64;
      sfx.playBounce(p.die.material, Math.min(0.75, Math.abs(p.vy) / 260));
    } else if (p.y > h - size - pad) {
      p.y = h - size - pad; p.vy = -Math.abs(p.vy) * 0.64;
      sfx.playBounce(p.die.material, Math.min(0.75, Math.abs(p.vy) / 260));
    }

    // Rotation
    if (p.z > 2 || Math.hypot(p.vx, p.vy) > 45) {
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;
    } else {
      // Smoothly snap to exact topFace orientation with natural resting yaw
      p.rx += (p.targetRx - p.rx) * 0.24;
      p.ry += (p.targetRy - p.ry) * 0.24;
      p.rz += ((p.targetRz || 0) - p.rz) * 0.22;
    }

    // Settle condition
    const speed = Math.hypot(p.vx, p.vy);
    const rotDiff = Math.abs(p.targetRx - p.rx) + Math.abs(p.targetRy - p.ry) + Math.abs((p.targetRz || 0) - p.rz);
    if (p.z <= 0.5 && Math.abs(p.vz) < 10 && speed < 14 && rotDiff < 1.2) {
      p.z = 0; p.vx = 0; p.vy = 0; p.vz = 0;
      p.rx = p.targetRx; p.ry = p.targetRy; p.rz = p.targetRz || 0;
      p.settled = true;
    }
  }

  // Pairwise separation + satisfying wood-on-wood clack on collision
  const minDist = size + 7;
  const nowMs = performance.now();
  for (let i = 0; i < physicsList.length; i++) {
    const a = physicsList[i];
    if (a.die.shattered) continue;
    for (let j = i + 1; j < physicsList.length; j++) {
      const b = physicsList[j];
      if (b.die.shattered) continue;
      const dx = (b.x - a.x);
      const dy = (b.y - a.y);
      const d = Math.hypot(dx, dy) || 0.01;
      if (d < minDist) {
        const push = (minDist - d) * 0.5;
        const nx = dx / d, ny = dy / d;
        const relSpeed = Math.hypot(a.vx - b.vx, a.vy - b.vy);
        if ((!a.settled || !b.settled) && relSpeed > 65 && nowMs - lastClackTs > 45) {
          lastClackTs = nowMs;
          sfx.playClack(Math.min(1, relSpeed / 260));
        }
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }

  physicsList.forEach(p => { if (!p.die.shattered) applyDieTransform(p); });

  if (state.isRolling && movingCount === 0) {
    state.isRolling = false;
    updateHUD();
  }
  requestAnimationFrame(physicsStep);
}
