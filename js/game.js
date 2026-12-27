// Core 8-round lifecycle and turn actions (start, submit, full-board reroll)

import {
  TOTAL_ROUNDS,
  TURNS_PER_ROUND,
  REROLLS_PER_TURN,
  getRoundConfig,
  makeTrayDice
} from './constants.js?v=2.0.0';
import { state, elRack, showToast } from './state.js?v=2.0.0';
import { sfx } from './audio.js?v=2.0.0';
import { fetchWordDefinition } from './dictionary.js?v=2.0.0';
import { rebuildTrayDice, triggerPhysicsRoll } from './physics.js?v=2.0.0';
import { computeScorePreview, renderRack, validateSubmittedWord, updateRackHeader, shakeRackCard } from './scoring.js?v=2.0.0';
import { updateHUD, openEndModal, showDefinitionCard, hideDefinitionCard, syncEndModalDefinition } from './ui.js?v=2.0.0';
import { saveRun, clearSave } from './save.js?v=2.0.0';

export function startRound(num, autoRoll = true) {
  const cfg = getRoundConfig(num);
  state.round = cfg.round;
  state.target = cfg.target;
  state.requiredMarks = cfg.marked;
  state.score = 0;
  state.turns = TURNS_PER_ROUND;
  state.rerolls = REROLLS_PER_TURN;
  state.playedWords = [];
  state.rackIds = [];
  state.isChecking = false;

  if (!Array.isArray(state.dice) || state.dice.length !== 7) {
    state.dice = makeTrayDice();
  } else {
    state.dice.forEach(d => {
      d.inRack = false;
      d.marked = false;
    });
  }

  document.getElementById('modal-end').classList.remove('open');
  rebuildTrayDice();
  renderRack();
  updateHUD();
  saveRun();

  if (autoRoll) {
    setTimeout(() => triggerPhysicsRoll(false), 120);
  }
}

export function startNewRun(autoRoll = true) {
  clearSave();
  state.dice = makeTrayDice();
  state.lastDefinition = null;
  hideDefinitionCard();
  startRound(1, autoRoll);
}

export async function submitWord() {
  if (state.isScoring || state.isRolling || state.isChecking) return;
  const calc = computeScorePreview(state.rackIds);
  if (!calc.word) return;

  // Validate word strictly on submit (never while spelling)
  state.isChecking = true;
  updateRackHeader();
  updateHUD();

  const check = await validateSubmittedWord(calc.word, state.rackIds);
  state.isChecking = false;

  if (!check.valid) {
    sfx.playClack(0.6);
    shakeRackCard();
    showToast(check.reason || 'Invalid word', 2400);
    updateRackHeader();
    updateHUD();
    return;
  }

  if (check.source === 'offline') {
    showToast('Dict offline — accepted word');
  }

  state.isScoring = true;
  updateHUD();

  // Fetch definition in parallel with the scoring animation
  const defPromise = fetchWordDefinition(calc.word);

  // Punchy left-to-right animation
  const tiles = Array.from(elRack.querySelectorAll('.rack-tile'));
  for (let i = 0; i < calc.steps.length; i++) {
    const step = calc.steps[i];
    const tile = tiles[i];
    if (tile) {
      tile.classList.add('pop');
      const c = document.createElement('span');
      c.className = 'callout';
      c.textContent = step.label;
      tile.appendChild(c);
    }
    document.getElementById('math-pts').textContent = step.pts;
    document.getElementById('math-mult').textContent = step.mult;
    document.getElementById('math-tot').textContent = step.pts * step.mult;
    sfx.playChime(i);
    await new Promise(r => setTimeout(r, 230));
    if (tile) tile.classList.remove('pop');
  }

  // Final full-tray total update if all 7 dice were used
  if (calc.isFullTray) {
    document.getElementById('math-pts').textContent = calc.pts;
    document.getElementById('math-mult').textContent = calc.mult;
    document.getElementById('math-tot').textContent = calc.total;
  }

  state.score += calc.total;
  state.playedWords.push(calc.word);
  state.turns--;

  showToast(`+${calc.total} pts for ${calc.word}!`);

  // Always show definition in both tray card AND end-of-round modal if it opens
  const fallbackDef = {
    word: calc.word,
    partOfSpeech: state.dictMode === 'uk' ? 'British Scrabble' : '',
    definition: 'Looking up definition...'
  };
  showDefinitionCard(fallbackDef);
  syncEndModalDefinition();

  defPromise.then(info => {
    const finalInfo = info || {
      word: calc.word,
      partOfSpeech: state.dictMode === 'uk' ? 'British Scrabble' : '',
      definition: state.dictMode === 'uk'
        ? 'Valid British Scrabble word (no online definition found).'
        : 'No online definition found for this word.'
    };
    showDefinitionCard(finalInfo);
    syncEndModalDefinition();
  });

  state.dice.forEach(d => {
    d.inRack = false;
    d.marked = false;
  });
  state.rackIds = [];
  state.isScoring = false;

  // Check win / lose
  if (state.score >= state.target) {
    sfx.playVictory();
    const runComplete = state.round >= TOTAL_ROUNDS;
    if (runComplete) {
      clearSave();
    } else {
      saveRun();
    }
    openEndModal(true, runComplete);
    updateHUD();
    return;
  }
  if (state.turns <= 0) {
    clearSave();
    openEndModal(false, false);
    updateHUD();
    return;
  }

  // Next turn: reset full-board rerolls and roll all 7 dice fresh
  state.rerolls = REROLLS_PER_TURN;
  renderRack();
  updateHUD();
  saveRun();
  setTimeout(() => triggerPhysicsRoll(false), 180);
}

export function rerollBoard() {
  if (state.isRolling || state.isScoring || state.isChecking || state.rerolls <= 0) {
    if (state.rerolls <= 0) showToast('No re-rolls left this turn');
    return;
  }
  state.rerolls--;
  triggerPhysicsRoll(false);
  updateHUD();
  saveRun();
}
