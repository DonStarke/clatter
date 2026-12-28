// Event delegation, splash screen, Wild picker wiring, tutorial, and application entry point

import { APP_VERSION, TOTAL_ROUNDS } from './constants.js?v=3.0.0';
import { state, elRack, showToast } from './state.js?v=3.0.0';
import { sfx } from './audio.js?v=3.0.0';
import { initDictionary } from './dictionary.js?v=3.0.0';
import { rebuildTrayDice, syncDieClasses, triggerPhysicsRoll, physicsStep, setDieClickHandler, handleTrayResize } from './physics.js?v=3.0.0';
import { renderRack } from './scoring.js?v=3.0.0';
import { startRound, startNewRun, submitWord, rerollBoard, choosePerkAndStartNext } from './game.js?v=3.0.0';
import {
  updateHUD,
  openEndModal,
  hideDefinitionCard,
  initWildPickerUI,
  openWildPicker,
  closeWildPicker,
  openActivePerksModal,
  setPerkChoiceHandler
} from './ui.js?v=3.0.0';
import { saveRun, loadSaveMeta, applySaveData, loadHighScores } from './save.js?v=3.0.0';
import { openTutorial, bindTutorialEvents } from './tutorial.js?v=3.0.0';

const elSplash = document.getElementById('splash-overlay');

function isSplashOpen() {
  return !elSplash.classList.contains('hidden');
}

function syncDictButton() {
  document.getElementById('btn-dict').textContent = state.dictMode === 'uk' ? 'DICT: UK' : 'DICT: FREE';
}

function setupSplash() {
  const verEl = document.getElementById('splash-version');
  if (verEl) verEl.textContent = APP_VERSION;

  const high = loadHighScores();
  const bestEl = document.getElementById('splash-best');
  if (bestEl && high && high.bestRunScore > 0) {
    const parts = [`BEST RUN: ${high.bestRunScore.toLocaleString()}`];
    if (high.bestRound > 0) parts.push(`MAX RND ${high.bestRound}`);
    if (high.bestWord) parts.push(`TOP WORD: ${high.bestWord}`);
    bestEl.textContent = parts.join(' · ');
    bestEl.style.display = 'block';
  }

  const saved = loadSaveMeta();
  const btnCont = document.getElementById('btn-splash-continue');
  const metaEl = document.getElementById('splash-save-meta');

  if (saved) {
    btnCont.style.display = 'flex';
    const roundLbl = saved.round > TOTAL_ROUNDS ? `ENDLESS ${saved.round}` : `RND ${saved.round}/${TOTAL_ROUNDS}`;
    const status = saved.awaitingPerk || saved.score >= saved.target
      ? 'Cleared • Pick Upgrade'
      : `${saved.turns} turn${saved.turns === 1 ? '' : 's'} · ${saved.rerolls} reroll${saved.rerolls === 1 ? '' : 's'}`;
    metaEl.textContent = `${roundLbl} • ${saved.score}/${saved.target} • ${status}`;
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
    if (state.awaitingPerk || state.score >= state.target) {
      openEndModal(true, state.round === TOTAL_ROUNDS);
    } else {
      showToast(`Resumed Round ${state.round}`);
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
    triggerPhysicsRoll(false, true);
    saveRun();
  });
}

// Remove ONLY the tapped die from the Word Rack (making Lock & Chase word editing effortless!)
function removeSingleFromRack(id) {
  const idx = state.rackIds.indexOf(id);
  if (idx === -1) return;
  state.rackIds.splice(idx, 1);
  const die = state.dice.find(d => d.id === id);
  if (die) {
    die.inRack = false;
    die.wildLetter = null;
  }
  syncDieClasses();
  renderRack();
  updateHUD();
}

document.addEventListener('pointerdown', () => sfx.unlock(), { once: true, passive: true });

setPerkChoiceHandler((perkId) => choosePerkAndStartNext(perkId));

setDieClickHandler((id) => {
  if (state.isRolling || state.isScoring || state.isChecking) return;
  const die = state.dice.find(d => d.id === id);
  if (!die) return;
  sfx.playClick();

  // If already locked in rack, unlock just this die
  if (die.inRack) {
    closeWildPicker();
    removeSingleFromRack(id);
    return;
  }

  // If this die landed on Wild '?', open the fast A-Z picker!
  const rawFace = die.faces[die.topFace];
  if (rawFace === '?') {
    openWildPicker((chosenLetter) => {
      if (state.isRolling || state.isScoring || state.isChecking) return;
      die.wildLetter = chosenLetter;
      die.inRack = true;
      state.rackIds.push(id);
      sfx.playWildPick();
      syncDieClasses();
      renderRack();
      updateHUD();
    });
    return;
  }

  closeWildPicker();
  die.inRack = true;
  state.rackIds.push(id);
  syncDieClasses();
  renderRack();
  updateHUD();
});

// Single tap on a tile in the Word Rack removes JUST that tile (unlocking it back to the tray)
elRack.addEventListener('click', (e) => {
  if (state.isScoring || state.isChecking) return;
  const tile = e.target.closest('.rack-tile');
  if (!tile) return;
  sfx.playClick();
  closeWildPicker();
  removeSingleFromRack(tile.dataset.id);
});

document.getElementById('btn-clear').addEventListener('click', () => {
  if (state.isScoring || state.isChecking) return;
  sfx.playClick();
  closeWildPicker();
  state.dice.forEach(d => {
    d.inRack = false;
    d.wildLetter = null;
  });
  state.rackIds = [];
  syncDieClasses();
  renderRack();
  updateHUD();
});

document.getElementById('btn-roll').addEventListener('click', rerollBoard);
document.getElementById('btn-submit').addEventListener('click', submitWord);

document.getElementById('btn-close-def').addEventListener('click', () => {
  sfx.playClick();
  hideDefinitionCard();
});

document.getElementById('btn-perks').addEventListener('click', () => {
  sfx.playClick();
  openActivePerksModal();
});

document.getElementById('btn-close-perks').addEventListener('click', () => {
  sfx.playClick();
  document.getElementById('modal-perks').classList.remove('open');
});

document.getElementById('modal-perks').addEventListener('click', (e) => {
  if (e.target.id === 'modal-perks') {
    document.getElementById('modal-perks').classList.remove('open');
  }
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

document.getElementById('btn-next').addEventListener('click', () => startRound(state.round + 1, true));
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
  initWildPickerUI();
  syncDictButton();
  bindTutorialEvents();
  setupSplash();
  requestAnimationFrame(physicsStep);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
