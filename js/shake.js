// Mobile DeviceMotion 6-DOF shake-to-roll sensor (full-board shake)
// Couples live accelerometer, gyroscope (rotationRate), and gravity tilt to 3D dice physics

import { state, showToast } from './state.js?v=3.0.0';
import { sfx } from './audio.js?v=3.0.0';
import { startLiveShake, applyLiveShakeForce, endLiveShake } from './physics.js?v=3.0.0';
import { updateHUD } from './ui.js?v=3.0.0';
import { saveRun } from './save.js?v=3.0.0';

const DEG2RAD = Math.PI / 180;

// Combined accelerometer (m/s²) + gyroscope (rad/s * 1.25) energy thresholds
const START_ENERGY_THRESHOLD = 13.5;  // requires an intentional shake (ignores casual tilts/pickups)
const ACTIVE_ENERGY_THRESHOLD = 4.8;  // keeps dice tumbling responsively once shaking starts
const START_CONFIRM_WINDOW_MS = 280;  // require 2 strong readings within this window to begin
const SHAKE_STOP_MS = 280;            // calm duration before letting dice settle flat
const MIN_IMPULSE_GAP_MS = 38;        // rate limit physics updates (~26 Hz)
const MIN_SOUND_GAP_MS = 65;          // rate limit rattle audio bursts
const POST_SETTLE_COOLDOWN_MS = 480;  // brief pause after releasing a shake

let gx = 0, gy = 0, gz = -9.8, gInit = false;
let motionEvents = 0;
let shakeActive = false;
let startHitTs = 0;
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
  if (!el) return;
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

  // 1. Track gravity vector (for box tilt physics)
  const accG = e.accelerationIncludingGravity;
  if (accG && (accG.x !== null || accG.y !== null || accG.z !== null)) {
    const rx = accG.x || 0, ry = accG.y || 0, rz = accG.z || 0;
    if (!gInit) {
      gx = rx; gy = ry; gz = rz; gInit = true;
    } else {
      gx = 0.80 * gx + 0.20 * rx;
      gy = 0.80 * gy + 0.20 * ry;
      gz = 0.80 * gz + 0.20 * rz;
    }
  }

  // 2. Linear acceleration (phone translation inertia)
  let ax = 0, ay = 0, az = 0;
  const acc = e.acceleration;
  if (acc && (acc.x !== null || acc.y !== null || acc.z !== null)) {
    ax = acc.x || 0;
    ay = acc.y || 0;
    az = acc.z || 0;
  } else if (accG && gInit) {
    ax = (accG.x || 0) - gx;
    ay = (accG.y || 0) - gy;
    az = (accG.z || 0) - gz;
  }

  // 3. Gyroscope angular velocity (deg/s -> rad/s)
  const rot = e.rotationRate;
  const wx = rot && typeof rot.beta === 'number' && !Number.isNaN(rot.beta) ? rot.beta * DEG2RAD : 0;   // pitch (X)
  const wy = rot && typeof rot.alpha === 'number' && !Number.isNaN(rot.alpha) ? rot.alpha * DEG2RAD : 0; // yaw/twist (Y)
  const wz = rot && typeof rot.gamma === 'number' && !Number.isNaN(rot.gamma) ? rot.gamma * DEG2RAD : 0; // roll/bank (Z)

  const mag = Math.hypot(ax, ay, az);
  const gyroMag = Math.hypot(wx, wy, wz);
  const energy = mag + gyroMag * 1.25;
  const now = Date.now();

  if (!shakeEnabledCheck()) {
    startHitTs = 0;
    if (shakeActive) finishActiveShake();
    return;
  }

  if (!shakeActive) {
    if (now - lastEndTs < POST_SETTLE_COOLDOWN_MS) return;
    if (energy < START_ENERGY_THRESHOLD) {
      if (startHitTs && now - startHitTs > START_CONFIRM_WINDOW_MS) startHitTs = 0;
      return;
    }
    if (state.isScoring || state.isRolling || state.isChecking) return;
    // Confirm 2 strong readings within window so a brief bump/tilt never spends a reroll
    if (!startHitTs || now - startHitTs > START_CONFIRM_WINDOW_MS) {
      startHitTs = now;
      return;
    }
    startHitTs = 0;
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

  if (energy >= ACTIVE_ENERGY_THRESHOLD) {
    lastActiveMotionTs = now;
    clearTimeout(stopTimer);
    stopTimer = setTimeout(finishActiveShake, SHAKE_STOP_MS);

    if (now - lastImpulseTs >= MIN_IMPULSE_GAP_MS) {
      lastImpulseTs = now;
      applyLiveShakeForce({ ax, ay, az, mag, wx, wy, wz, gx, gy, gz });
    }

    const strength = Math.min(1, energy / 17);
    const soundGap = Math.max(MIN_SOUND_GAP_MS, 130 - strength * 58);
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
