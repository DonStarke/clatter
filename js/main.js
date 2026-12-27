// Event delegation, splash screen, tutorial wiring, and application entry point

import { APP_VERSION } from './constants.js?v=1.3.1';
import { state, elRack, showToast } from './state.js?v=1.3.1';
import { sfx } from './audio.js?v=1.3.1';
import { rebuildTrayDice, syncDieClasses, triggerPhysicsRoll, physicsStep, setDieClickHandler, setDieFace, handleTrayResize } from './physics.js?v=1.3.1';
import { renderRack } from './scoring.js?v=1.3.1';
import { startEncounter, startNewRun, submitWord, flushDice, rerollUnlocked } from './game.js?v=1.3.1';
import { updateHUD, openSetModal, openPouchModal, openEndModal } from './ui.js?v=1.3.1';
import { initShakeSensor, handleMotion, setSensorBadge, getMotionEvents, setShakeGuard } from './shake.js?v=1.3.1';
import { saveRun, loadSaveMeta, applySaveData } from './save.js?v=1.3.1';
import { openTutorial, bindTutorialEvents, isTutorialOpen } from './tutorial.js?v=1.3.1';

const elSplash = document.getElementById('splash-overlay');

function isSplashOpen() {
  return !elSplash.classList.contains('hidden');
}

function isAnyModalOpen() {
  return (
    document.getElementById('modal-set').classList.contains('open') ||
    document.getElementById('modal-pouch').classList.contains('open') ||
    document.getElementById('modal-end').classList.contains('open')
  );
}

function syncDictButton() {
  document.getElementById('btn-dict').textContent = state.dictMode === 'free' ? 'DICT: FREE' : 'DICT: ONLINE';
}

function setupSplash() {
  const verEl = document.getElementById('splash-version');
  if (verEl) verEl.textContent = APP_VERSION;

  const saved = loadSaveMeta();
  const btnCont = document.getElementById('btn-splash-continue');
  const metaEl = document.getElementById('splash-save-meta');

  if (saved) {
    btnCont.style.display = 'flex';
    const status = saved.score >= saved.target ? 'Cleared • Next ready' : `${saved.turns} turn${saved.turns === 1 ? '' : 's'} left`;
    metaEl.textContent = `ENC ${saved.encounter} • ${saved.score}/${saved.target} • ${status}`;
  } else {
    btnCont.style.display = 'none';
  }

  btnCont.addEventListener('click', () => {
    sfx.unlock();
    sfx.playClick();
    const latest = loadSaveMeta();
    if (!latest) {
      startNewGameWithTutorial();
      return;
    }
    applySaveData(latest);
    syncDictButton();
    elSplash.classList.add('hidden');
    rebuildTrayDice();
    renderRack();
    updateHUD();
    if (state.score >= state.target) {
      openEndModal(true);
    } else {
      showToast(`Resumed ENC ${state.encounter}`);
    }
  });

  document.getElementById('btn-splash-new').addEventListener('click', () => {
    sfx.unlock();
    sfx.playClick();
    startNewGameWithTutorial();
  });
}

function startNewGameWithTutorial() {
  elSplash.classList.add('hidden');
  startNewRun(false);
  openTutorial(() => {
    triggerPhysicsRoll(false);
    saveRun();
  });
}

// Only allow shake-to-roll while actively looking at the tray
setShakeGuard(() => !isSplashOpen() && !isTutorialOpen() && !isAnyModalOpen());

document.addEventListener('pointerdown', () => sfx.unlock(), { once: true, passive: true });

setDieClickHandler((id) => {
  if (state.isRolling || state.isScoring) return;
  const die = state.hand.find(d => d.id === id);
  if (!die || die.shattered) return;
  sfx.playClick();

  if (state.mode === 'lock') {
    die.locked = !die.locked;
    syncDieClasses();
    saveRun();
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

document.getElementById('btn-dict').addEventListener('click', () => {
  sfx.playClick();
  state.dictMode = state.dictMode === 'free' ? 'online' : 'free';
  syncDictButton();
  saveRun();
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
    showToast(getMotionEvents() > 0 ? 'Give phone a firm shake to roll!' : 'Sensors blocked in iframe — use ROLL');
  }
});

document.getElementById('btn-pouch').addEventListener('click', openPouchModal);
document.getElementById('btn-close-pouch').addEventListener('click', () => document.getElementById('modal-pouch').classList.remove('open'));

document.getElementById('set-grid').addEventListener('click', (e) => {
  const b = e.target.closest('.set-choice');
  if (!b || !state.setTargetId) return;
  const faceIdx = Number(b.dataset.face);
  setDieFace(state.setTargetId, faceIdx);
  state.setTokens--;
  state.mode = 'spell';
  state.setTargetId = null;
  document.getElementById('modal-set').classList.remove('open');
  renderRack();
  updateHUD();
  saveRun();
  showToast('Die face set!');
});

document.getElementById('btn-close-set').addEventListener('click', () => {
  state.mode = 'spell';
  document.getElementById('modal-set').classList.remove('open');
  updateHUD();
});

document.getElementById('btn-next').addEventListener('click', () => startEncounter(state.encounter + 1));
document.getElementById('btn-new').addEventListener('click', () => {
  document.getElementById('modal-end').classList.remove('open');
  startNewGameWithTutorial();
});

window.addEventListener('resize', () => {
  if (!isSplashOpen()) handleTrayResize();
});

let booted = false;
function boot() {
  if (booted) return;
  booted = true;
  bindTutorialEvents();
  setupSplash();
  initShakeSensor();
  requestAnimationFrame(physicsStep);
}

// Modules are deferred; window.onload may already have fired on mobile/cached loads
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
