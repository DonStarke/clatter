// CSS 3D dice DOM creation and bouncy tray physics loop

import { LETTER_PTS, MAT_META, FACE_ROT } from './constants.js';
import { state, elTray } from './state.js';
import { sfx } from './audio.js';
import { renderRack } from './scoring.js';
import { updateHUD } from './ui.js';

export let physicsList = []; // { die, el, cubeEl, shadowEl, x, y, z, vx, vy, vz, rx, ry, rz, vrx, vry, vrz, targetRx, targetRy, settled }
let lastTs = 0;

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

  for (let f = 0; f < 6; f++) {
    const face = document.createElement('div');
    const letter = die.faces[f];
    face.className = `face face-${f} ${meta.css}`;
    face.textContent = letter;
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

  return { slot, cube, shadowEl };
}

export function getTrayBounds() {
  const w = Math.max(240, elTray.clientWidth);
  const h = Math.max(220, elTray.clientHeight);
  return { w, h, pad: 18, size: 56 };
}

export function applyDieTransform(p) {
  const shadowScale = 1 + p.z * 0.0022;
  const shadowOpacity = Math.max(0.18, 0.54 - p.z * 0.0028);
  p.shadowEl.style.transform = `translate3d(${(p.x + p.z * 0.14).toFixed(1)}px, ${(p.y + 6 + p.z * 0.18).toFixed(1)}px, 0) scale(${shadowScale.toFixed(2)})`;
  p.shadowEl.style.opacity = shadowOpacity.toFixed(2);
  p.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, ${p.z.toFixed(1)}px)`;
  p.cubeEl.style.transform = `rotateX(${p.rx.toFixed(1)}deg) rotateY(${p.ry.toFixed(1)}deg) rotateZ(${p.rz.toFixed(1)}deg)`;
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
    const { slot, cube, shadowEl } = buildDieDOM(die);
    const x = Math.max(12, Math.min(w - size - 12, cols[i % 7] * w - size / 2));
    const y = Math.max(16, Math.min(h - size - 16, rows[i % 7] * h - size / 2));
    const target = FACE_ROT[die.topFace];
    const p = {
      die, el: slot, cubeEl: cube, shadowEl,
      x, y, z: 0,
      vx: 0, vy: 0, vz: 0,
      rx: target.rx, ry: target.ry, rz: 0,
      vrx: 0, vry: 0, vrz: 0,
      targetRx: target.rx, targetRy: target.ry,
      settled: true
    };
    applyDieTransform(p);
    physicsList.push(p);
  });
  syncDieClasses();
}

export function triggerPhysicsRoll(onlyUnlocked = true) {
  const { w, h, size } = getTrayBounds();
  sfx.playRattle();
  state.isRolling = true;
  let anyMoving = false;

  physicsList.forEach(p => {
    if (p.die.shattered) return;
    if (onlyUnlocked && p.die.locked) return;
    anyMoving = true;
    p.die.inRack = false;
    p.die.topFace = Math.floor(Math.random() * 6);
    const target = FACE_ROT[p.die.topFace];
    p.targetRx = target.rx;
    p.targetRy = target.ry;
    p.settled = false;
    // Launch upward with bouncy tumble
    p.z = 26 + Math.random() * 32;
    p.vz = 150 + Math.random() * 140;
    const angle = Math.random() * Math.PI * 2;
    const speed = 150 + Math.random() * 210;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed;
    p.vrx = (Math.random() > 0.5 ? 1 : -1) * (540 + Math.random() * 420);
    p.vry = (Math.random() > 0.5 ? 1 : -1) * (540 + Math.random() * 420);
    p.vrz = (Math.random() - 0.5) * 320;
    // Nudge slightly inside bounds
    p.x = Math.max(16, Math.min(w - size - 16, p.x));
    p.y = Math.max(20, Math.min(h - size - 20, p.y));
  });

  state.rackIds = [];
  state.selectedRackId = null;
  syncDieClasses();
  renderRack();
  updateHUD();

  if (!anyMoving) {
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
      if (Math.abs(p.vz) > 95) {
        sfx.playBounce(p.die.material, Math.abs(p.vz) / 360);
        p.vz = -p.vz * 0.48;
        p.vx *= 0.8;
        p.vy *= 0.8;
        p.vrx *= 0.72;
        p.vry *= 0.72;
        p.vrz *= 0.65;
      } else {
        p.vz = 0;
        p.vx *= 0.84;
        p.vy *= 0.84;
      }
    }

    // Wall bounces
    if (p.x < pad) {
      p.x = pad; p.vx = Math.abs(p.vx) * 0.65;
      sfx.playBounce(p.die.material, 0.35);
    } else if (p.x > w - size - pad) {
      p.x = w - size - pad; p.vx = -Math.abs(p.vx) * 0.65;
      sfx.playBounce(p.die.material, 0.35);
    }
    if (p.y < pad) {
      p.y = pad; p.vy = Math.abs(p.vy) * 0.65;
      sfx.playBounce(p.die.material, 0.35);
    } else if (p.y > h - size - pad) {
      p.y = h - size - pad; p.vy = -Math.abs(p.vy) * 0.65;
      sfx.playBounce(p.die.material, 0.35);
    }

    // Rotation
    if (p.z > 2 || Math.hypot(p.vx, p.vy) > 45) {
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;
    } else {
      // Smoothly snap to exact topFace orientation
      p.rx += (p.targetRx - p.rx) * 0.24;
      p.ry += (p.targetRy - p.ry) * 0.24;
      p.rz += (0 - p.rz) * 0.24;
    }

    // Settle condition
    const speed = Math.hypot(p.vx, p.vy);
    const rotDiff = Math.abs(p.targetRx - p.rx) + Math.abs(p.targetRy - p.ry) + Math.abs(p.rz);
    if (p.z <= 0.5 && Math.abs(p.vz) < 10 && speed < 14 && rotDiff < 1.2) {
      p.z = 0; p.vx = 0; p.vy = 0; p.vz = 0;
      p.rx = p.targetRx; p.ry = p.targetRy; p.rz = 0;
      p.settled = true;
    }
  }

  // Pairwise separation so dice never overlap badly
  const minDist = size + 6;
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
        if (!a.settled) { a.x -= nx * push; a.y -= ny * push; }
        if (!b.settled) { b.x += nx * push; b.y += ny * push; }
        if (a.settled && b.settled) {
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
        }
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
