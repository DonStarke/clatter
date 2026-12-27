// Mobile DeviceMotion shake-to-roll sensor (tuned to prevent accidental rolls)

import { state } from './state.js?v=1.1.1';
import { sfx } from './audio.js?v=1.1.1';
import { rerollUnlocked } from './game.js?v=1.1.1';

// Tuning knobs: require an intentional multi-peak shake, not a gentle lower/tilt
const SHAKE_THRESHOLD = 17.5;    // m/s² linear acceleration per peak
const REQUIRED_PEAKS = 3;        // distinct strong jolts needed
const PEAK_WINDOW_MS = 700;      // window to accumulate those peaks
const MIN_PEAK_GAP_MS = 95;      // debounce so one bump doesn't count twice
const ROLL_COOLDOWN_MS = 1200;   // minimum time between shake rolls

let gx = 0, gy = 0, gz = 0, gInit = false;
let motionEvents = 0;
let lastShakeTs = 0;
let lastPeakTs = 0;
let peakTimes = [];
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
    // Faster low-pass tracks normal tilting/lowering so it isn't misread as a shake
    gx = 0.72 * gx + 0.28 * ax;
    gy = 0.72 * gy + 0.28 * ay;
    gz = 0.72 * gz + 0.28 * az;
    mag = Math.hypot(ax - gx, ay - gy, az - gz);
  }

  const now = Date.now();
  if (now - lastShakeTs < ROLL_COOLDOWN_MS) {
    peakTimes = [];
    return;
  }

  // Only count peaks when the player is actively on the board
  if (!shakeEnabledCheck()) {
    peakTimes = [];
    return;
  }

  if (mag > SHAKE_THRESHOLD && now - lastPeakTs >= MIN_PEAK_GAP_MS) {
    lastPeakTs = now;
    peakTimes.push(now);
    peakTimes = peakTimes.filter(t => now - t <= PEAK_WINDOW_MS);

    if (peakTimes.length >= REQUIRED_PEAKS) {
      peakTimes = [];
      lastShakeTs = now;
      sfx.unlock();
      if (!state.isRolling && !state.isScoring && state.rerolls > 0) {
        rerollUnlocked();
      }
    }
  } else {
    // Drop stale peaks promptly
    if (peakTimes.length && now - peakTimes[0] > PEAK_WINDOW_MS) {
      peakTimes = peakTimes.filter(t => now - t <= PEAK_WINDOW_MS);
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
