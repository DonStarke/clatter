// Mobile DeviceMotion shake-to-roll sensor handling

import { state } from './state.js';
import { sfx } from './audio.js';
import { rerollUnlocked } from './game.js';

let gx = 0, gy = 0, gz = 0, gInit = false;
let motionEvents = 0;
let lastShakeTs = 0;

export function getMotionEvents() {
  return motionEvents;
}

export function setSensorBadge(cls, text) {
  const el = document.getElementById('btn-sensor');
  el.className = `btn status-pill ${cls}`;
  el.textContent = text;
}

export function handleMotion(e) {
  motionEvents++;
  if (motionEvents === 1) setSensorBadge('ready', 'SHAKE: READY');

  let mag = 0;
  const acc = e.acceleration;
  const accG = e.accelerationIncludingGravity;
  if (acc && (acc.x !== null || acc.y !== null || acc.z !== null)) {
    mag = Math.hypot(acc.x || 0, acc.y || 0, acc.z || 0);
  } else if (accG) {
    const ax = accG.x || 0, ay = accG.y || 0, az = accG.z || 0;
    if (!gInit) { gx = ax; gy = ay; gz = az; gInit = true; }
    gx = 0.8 * gx + 0.2 * ax;
    gy = 0.8 * gy + 0.2 * ay;
    gz = 0.8 * gz + 0.2 * az;
    mag = Math.hypot(ax - gx, ay - gy, az - gz);
  }

  const now = Date.now();
  if (mag > 11.5 && now - lastShakeTs > 700) {
    lastShakeTs = now;
    sfx.unlock();
    if (!state.isRolling && !state.isScoring && state.rerolls > 0) {
      rerollUnlocked();
    }
  }
}

export function initShakeSensor() {
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      setSensorBadge('tap', 'SHAKE: TAP');
      return;
    }
    window.addEventListener('devicemotion', handleMotion, { passive: true });
    setTimeout(() => {
      if (motionEvents === 0) setSensorBadge('blocked', 'SHAKE: BLOCKED');
    }, 2200);
  } catch (_) {
    setSensorBadge('blocked', 'SHAKE: BLOCKED');
  }
}
