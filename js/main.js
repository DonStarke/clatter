// Event delegation, splash screen, tutorial wiring, and application entry point

import { APP_VERSION } from './constants.js?v=1.4.0';
import { state, elRack, showToast } from './state.js?v=1.4.0';
import { sfx } from './audio.js?v=1.4.0';
import { initDictionary } from './dictionary.js?v=1.4.0';
import { rebuildTrayDice, syncDieClasses, triggerPhysicsRoll, physicsStep, setDieClickHandler, handleTrayResize } from './physics.js?v=1.4.0';
import { renderRack } from './scoring.js?v=1.4.0';
import { startEncounter, startNewRun, submitWord, flushDice, rerollUnlocked } from './game.js?v=1.4.0';
import { updateHUD, openPouchModal, openEndModal, hideDefinitionCard } from './ui.js?v=1.4.0';
import { initShakeSensor, handleMotion, setSensorBadge, getMotionEvents, setShakeGuard } from './shake.js?v=1.4.0';
import { saveRun, loadSaveMeta, applySaveData } from './save.js?v=1.4.0';
import { openTutorial, bindTutorialEvents, isTutorialOpen } from './tutorial.js?v=1.4.0';

const elSplash = document.getElementById('splash-overlay');

function isSplashOpen() {
  return !elSplash.classList.contains('hidden');
}

function isAnyModalOpen() {
  return (
    document.getElementById('modal-pouch').classList.contains('open') ||
    document.getElementById('modal-end').classList.contains('open')
  );
}

function syncDictButton() {
  document.getElementById('btn-dict').textContent = state.dictMode === 'uk' ? 'DICT: UK' : 'DICT: FREE';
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

// Helper: remove a die and all later dice from the Word Rack
function removeFromRackAt(index) {
  if (index < 0 || index >= state.rackIds.length) return;
  const removed = state.rackIds.splice(index);
  for (const rid of removed) {
    const rd = state.hand.find(d => d.id === rid);
    if (rd) rd.inRack = false;
  }
  syncDieClasses();
  renderRack();
}

// Only allow shake-to-roll while actively looking at the tray
setShakeGuard(() => !isSplashOpen() && !isTutorialOpen() && !isAnyModalOpen());

document.addEventListener('pointerdown', () => sfx.unlock(), { once: true, passive: true });

setDieClickHandler((id) => {
  if (state.isRolling || state.isScoring || state.isChecking) return;
  const die = state.hand.find(d => d.id === id);
  if (!die || die.shattered) return;
  sfx.playClick();

  if (state.mode === 'lock') {
    die.locked = !die.locked;
    syncDieClasses();
    saveRun();
    return;
  }

  // Spell mode: if already in rack, immediately remove it and any later dice
  if (die.inRack) {
    removeFromRackAt(state.rackIds.indexOf(id));
    return;
  }

  die.inRack = true;
  state.rackIds.push(id);
  syncDieClasses();
  renderRack();
});

// Single tap on a tile in the Word Rack immediately removes it AND all later tiles
elRack.addEventListener('click', (e) => {
  if (state.isScoring || state.isChecking) return;
  const tile = e.target.closest('.rack-tile');
  if (!tile) return;
  sfx.playClick();
  const idx = state.rackIds.indexOf(tile.dataset.id);
  if (idx !== -1) removeFromRackAt(idx);
});

document.getElementById('btn-clear').addEventListener('click', () => {
  if (state.isScoring || state.isChecking) return;
  sfx.playClick();
  state.hand.forEach(d => { d.inRack = false; });
  state.rackIds = [];
  syncDieClasses();
  renderRack();
});

document.getElementById('btn-lock').addEventListener('click', () => {
  sfx.playClick();
  state.mode = state.mode === 'lock' ? 'spell' : 'lock';
  updateHUD();
});

document.getElementById('btn-flush').addEventListener('click', flushDice);
document.getElementById('btn-roll').addEventListener('click', rerollUnlocked);
document.getElementById('btn-submit').addEventListener('click', submitWord);

document.getElementById('btn-close-def').addEventListener('click', () => {
  sfx.playClick();
  hideDefinitionCard();
});

document.getElementById('btn-dict').addEventListener('click', () => {
  sfx.playClick();
  state.dictMode = state.dictMode === 'uk' ? 'free' : 'uk';
  syncDictButton();
  saveRun();
  renderRack();
  showToast(state.dictMode === 'uk' ? 'British Scrabble Dictionary ON' : 'Free Word Mode ON');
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
  initDictionary(); // Preload British Scrabble dictionary immediately
  syncDictButton();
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
