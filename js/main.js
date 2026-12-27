// Event delegation and application entry point

import { FACE_ROT } from './constants.js';
import { state, elTray, elRack, showToast } from './state.js';
import { sfx } from './audio.js';
import { physicsList, rebuildTrayDice, applyDieTransform, syncDieClasses, physicsStep } from './physics.js';
import { renderRack } from './scoring.js';
import { startEncounter, startNewRun, submitWord, flushDice, rerollUnlocked } from './game.js';
import { updateHUD, openSetModal, openPouchModal } from './ui.js';
import { initShakeSensor, handleMotion, setSensorBadge, getMotionEvents } from './shake.js';

document.addEventListener('pointerdown', () => sfx.unlock(), { once: true, passive: true });

elTray.addEventListener('click', (e) => {
  const slot = e.target.closest('.die-slot');
  if (!slot || state.isRolling || state.isScoring) return;
  const id = slot.dataset.id;
  const die = state.hand.find(d => d.id === id);
  if (!die || die.shattered) return;
  sfx.playClick();

  if (state.mode === 'lock') {
    die.locked = !die.locked;
    syncDieClasses();
    return;
  }
  if (state.mode === 'set' && state.setTokens > 0) {
    openSetModal(id);
    return;
  }

  // Spell mode: toggle in/out of Word Rack
  if (die.inRack) {
    die.inRack = false;
    state.rackIds = state.rackIds.filter(x => x !== id);
    if (state.selectedRackId === id) state.selectedRackId = null;
  } else {
    die.inRack = true;
    state.rackIds.push(id);
    state.selectedRackId = id;
  }
  syncDieClasses();
  renderRack();
});

elRack.addEventListener('click', (e) => {
  const tile = e.target.closest('.rack-tile');
  if (!tile) return;
  sfx.playClick();
  const id = tile.dataset.id;
  if (state.selectedRackId === id) {
    // Second tap removes from rack
    const die = state.hand.find(d => d.id === id);
    if (die) die.inRack = false;
    state.rackIds = state.rackIds.filter(x => x !== id);
    state.selectedRackId = null;
    syncDieClasses();
  } else {
    state.selectedRackId = id;
  }
  renderRack();
});

document.getElementById('btn-move-l').addEventListener('click', () => {
  if (!state.selectedRackId) return;
  const i = state.rackIds.indexOf(state.selectedRackId);
  if (i > 0) {
    sfx.playClick();
    [state.rackIds[i - 1], state.rackIds[i]] = [state.rackIds[i], state.rackIds[i - 1]];
    renderRack();
  }
});

document.getElementById('btn-move-r').addEventListener('click', () => {
  if (!state.selectedRackId) return;
  const i = state.rackIds.indexOf(state.selectedRackId);
  if (i >= 0 && i < state.rackIds.length - 1) {
    sfx.playClick();
    [state.rackIds[i], state.rackIds[i + 1]] = [state.rackIds[i + 1], state.rackIds[i]];
    renderRack();
  }
});

document.getElementById('btn-clear').addEventListener('click', () => {
  sfx.playClick();
  state.hand.forEach(d => { d.inRack = false; });
  state.rackIds = [];
  state.selectedRackId = null;
  syncDieClasses();
  renderRack();
});

document.getElementById('btn-lock').addEventListener('click', () => {
  sfx.playClick();
  state.mode = state.mode === 'lock' ? 'spell' : 'lock';
  updateHUD();
});

document.getElementById('btn-set').addEventListener('click', () => {
  if (state.setTokens <= 0) return;
  sfx.playClick();
  state.mode = state.mode === 'set' ? 'spell' : 'set';
  updateHUD();
});

document.getElementById('btn-flush').addEventListener('click', flushDice);
document.getElementById('btn-roll').addEventListener('click', rerollUnlocked);
document.getElementById('btn-submit').addEventListener('click', submitWord);

document.getElementById('btn-dict').addEventListener('click', (e) => {
  sfx.playClick();
  state.dictMode = state.dictMode === 'free' ? 'online' : 'free';
  e.currentTarget.textContent = state.dictMode === 'free' ? 'DICT: FREE' : 'DICT: ONLINE';
  renderRack();
});

document.getElementById('btn-mute').addEventListener('click', (e) => {
  sfx.muted = !sfx.muted;
  e.currentTarget.textContent = sfx.muted ? '🔇' : '🔊';
});

document.getElementById('btn-sensor').addEventListener('click', async () => {
  sfx.unlock();
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
    try {
      const res = await DeviceMotionEvent.requestPermission();
      if (res === 'granted') {
        window.addEventListener('devicemotion', handleMotion, { passive: true });
        setSensorBadge('ready', 'SHAKE: READY');
        showToast('Shake-to-Roll enabled!');
      }
    } catch (_) {
      setSensorBadge('blocked', 'SHAKE: BLOCKED');
    }
  } else {
    showToast(getMotionEvents() > 0 ? 'Shake your phone to roll!' : 'Sensors blocked in iframe — use ROLL');
  }
});

document.getElementById('btn-pouch').addEventListener('click', openPouchModal);
document.getElementById('btn-close-pouch').addEventListener('click', () => document.getElementById('modal-pouch').classList.remove('open'));

document.getElementById('set-grid').addEventListener('click', (e) => {
  const b = e.target.closest('.set-choice');
  if (!b || !state.setTargetId) return;
  const faceIdx = Number(b.dataset.face);
  const p = physicsList.find(x => x.die.id === state.setTargetId);
  if (p) {
    p.die.topFace = faceIdx;
    const rot = FACE_ROT[faceIdx];
    p.targetRx = rot.rx; p.targetRy = rot.ry;
    p.rx = rot.rx; p.ry = rot.ry; p.rz = 0;
    applyDieTransform(p);
    sfx.playBounce(p.die.material, 0.5);
  }
  state.setTokens--;
  state.mode = 'spell';
  state.setTargetId = null;
  document.getElementById('modal-set').classList.remove('open');
  renderRack();
  updateHUD();
  showToast('Die face set!');
});

document.getElementById('btn-close-set').addEventListener('click', () => {
  state.mode = 'spell';
  document.getElementById('modal-set').classList.remove('open');
  updateHUD();
});

document.getElementById('btn-next').addEventListener('click', () => startEncounter(state.encounter + 1));
document.getElementById('btn-new').addEventListener('click', startNewRun);

window.addEventListener('resize', () => {
  if (!state.isRolling) rebuildTrayDice();
});

window.onload = function () {
  initShakeSensor();
  startNewRun();
  requestAnimationFrame(physicsStep);
};
