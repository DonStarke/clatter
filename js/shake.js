// Mobile DeviceMotion live shake-to-roll sensor
// Directly couples phone shaking to 3D dice physics and wooden rattle audio

import { state, showToast } from './state.js?v=1.2.1';
import { sfx } from './audio.js?v=1.2.1';
import { startLiveShake, applyLiveShakeForce, endLiveShake } from './physics.js?v=1.2.1';
import { updateHUD } from './ui.js?v=1.2.1';
import { saveRun } from './save.js?v=1.2.1';

// More responsive thresholds for continuous physical shaking
const START_SHAKE_THRESHOLD = 7.2;   // m/s² linear acceleration to begin shaking
const ACTIVE_SHAKE_THRESHOLD = 3.8;  // m/s² to keep dice rattling while shaking
const SHAKE_STOP_MS = 260;           // calm duration before letting dice settle
const MIN_IMPULSE_GAP_MS = 45;       // rate limit physics impulses (~22 Hz)
const MIN_SOUND_GAP_MS = 70;         // rate limit rattle audio bursts
const POST_SETTLE_COOLDOWN_MS = 450; // brief pause after releasing a shake

let gx = 0, gy = 0, gz = 0, gInit = false;
let motionEvents = 0;
let shakeActive = false;
let lastActiveMotionTs = 0;
let lastImpulseTs = 0;
let lastSoundTs = 0;
let lastEndTs = 0;
let stopTimer = null;
let shakeEnabledCheck = () => true;

export function setShakeGuard(fn) {
  shakeEnabledCheck = fn;
}

export function getMotionEvents() {
  return motionEvents;
}

export function setSensorBadge(cls, text) {
  const el = document.getElementById('btn-sensor');
  el.className = `btn status-pill ${cls}`;
  el.textContent = text;
}

function finishActiveShake() {
  clearTimeout(stopTimer);
  stopTimer = null;
  if (!shakeActive) return;
  shakeActive = false;
  lastEndTs = Date.now();
  endLiveShake();
}

export function handleMotion(e) {
  motionEvents++;
  if (motionEvents === 1) setSensorBadge('ready', 'SHAKE: READY');

  let ax = 0, ay = 0, az = 0;
  const acc = e.acceleration;
  const accG = e.accelerationIncludingGravity;
  if (acc && (acc.x !== null || acc.y !== null || acc.z !== null)) {
    ax = acc.x || 0;
    ay = acc.y || 0;
    az = acc.z || 0;
  } else if (accG) {
    const rx = accG.x || 0, ry = accG.y || 0, rz = accG.z || 0;
    if (!gInit) { gx = rx; gy = ry; gz = rz; gInit = true; }
    // Fast low-pass strips gravity so normal orientation changes don't read as shakes
    gx = 0.78 * gx + 0.22 * rx;
    gy = 0.78 * gy + 0.22 * ry;
    gz = 0.78 * gz + 0.22 * rz;
    ax = rx - gx;
    ay = ry - gy;
    az = rz - gz;
  }

  const mag = Math.hypot(ax, ay, az);
  const now = Date.now();

  if (!shakeEnabledCheck()) {
    if (shakeActive) finishActiveShake();
    return;
  }

  if (!shakeActive) {
    if (now - lastEndTs < POST_SETTLE_COOLDOWN_MS) return;
    if (mag < START_SHAKE_THRESHOLD) return;
    if (state.isScoring || state.isRolling) return;
    if (state.rerolls <= 0) {
      lastEndTs = now;
      showToast('No re-rolls left this turn');
      return;
    }

    sfx.unlock();
    const started = startLiveShake();
    if (!started) return;

    shakeActive = true;
    state.rerolls--;
    updateHUD();
    saveRun();
    sfx.vibe(14);
  }

  if (mag >= ACTIVE_SHAKE_THRESHOLD) {
    lastActiveMotionTs = now;
    clearTimeout(stopTimer);
    stopTimer = setTimeout(finishActiveShake, SHAKE_STOP_MS);

    if (now - lastImpulseTs >= MIN_IMPULSE_GAP_MS) {
      lastImpulseTs = now;
      applyLiveShakeForce(ax, ay, az, mag);
    }

    const strength = Math.min(1, mag / 16);
    const soundGap = Math.max(MIN_SOUND_GAP_MS, 130 - strength * 55);
    if (now - lastSoundTs >= soundGap) {
      lastSoundTs = now;
      sfx.playShakePulse(strength);
    }
  } else if (now - lastActiveMotionTs >= SHAKE_STOP_MS) {
    finishActiveShake();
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
