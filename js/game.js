// Core 5-round + Endless lifecycle, Lock & Chase rerolls, scoring, streaks, and perk selection

import {
  TOTAL_ROUNDS,
  TURNS_PER_ROUND,
  REROLLS_PER_ROUND,
  MAX_CARRYOVER_REROLLS,
  getRoundConfig,
  makeTrayDice
} from './constants.js?v=3.0.0';
import { state, elRack, showToast } from './state.js?v=3.0.0';
import { sfx } from './audio.js?v=3.0.0';
import { getPerkModifiers, rollPerkChoices, applyPerk } from './perks.js?v=3.0.0';
import { fetchWordDefinition } from './dictionary.js?v=3.0.0';
import { rebuildTrayDice, triggerPhysicsRoll } from './physics.js?v=3.0.0';
import { computeScorePreview, renderRack, validateSubmittedWord, updateRackHeader, shakeRackCard } from './scoring.js?v=3.0.0';
import {
  updateHUD,
  openEndModal,
  showDefinitionCard,
  hideDefinitionCard,
  syncEndModalDefinition,
  closeWildPicker
} from './ui.js?v=3.0.0';
import { saveRun, clearSave, recordHighScore } from './save.js?v=3.0.0';

export function startRound(num, autoRoll = true) {
  const cfg = getRoundConfig(num);
  const mods = getPerkModifiers();
  const bonusRerolls = state.carryoverRerolls || 0;

  state.round = cfg.round;
  state.target = cfg.target;
  state.goldCount = cfg.goldCount;
  state.endlessMode = !!cfg.isEndless;
  state.score = 0;
  state.turns = TURNS_PER_ROUND + mods.extraTurns;
  state.rerolls = REROLLS_PER_ROUND + mods.extraRerolls + bonusRerolls;
  state.carryoverRerolls = 0;
  state.playedWords = [];
  state.rackIds = [];
  state.pendingPerks = [];
  state.awaitingPerk = false;
  state.isChecking = false;

  if (!Array.isArray(state.dice) || state.dice.length < 7) {
    state.dice = makeTrayDice();
  } else {
    state.dice.forEach(d => {
      d.inRack = false;
      d.marked = false;
      d.wildLetter = null;
    });
  }

  closeWildPicker();
  hideDefinitionCard();
  document.getElementById('modal-end').classList.remove('open');
  rebuildTrayDice();
  renderRack();
  updateHUD();
  saveRun();

  if (bonusRerolls > 0) {
    showToast(`+${bonusRerolls} bonus reroll${bonusRerolls === 1 ? '' : 's'} carried over!`, 2300);
  }

  if (autoRoll) {
    setTimeout(() => triggerPhysicsRoll(false, true), 120);
  }
}

export function startNewRun(autoRoll = true) {
  clearSave();
  state.dice = makeTrayDice();
  state.perks = [];
  state.pendingPerks = [];
  state.awaitingPerk = false;
  state.streak = 0;
  state.runScore = 0;
  state.bestWord = '';
  state.bestWordScore = 0;
  state.carryoverRerolls = 0;
  state.endlessMode = false;
  state.lastDefinition = null;
  hideDefinitionCard();
  startRound(1, autoRoll);
}

export function choosePerkAndStartNext(perkId) {
  const applied = applyPerk(perkId);
  sfx.playPerkPick();
  state.awaitingPerk = false;
  state.pendingPerks = [];
  const nextRound = state.round + 1;
  startRound(nextRound, true);
  if (applied) {
    setTimeout(() => showToast(`${applied.def.emoji} ${applied.detail}`, 2600), 260);
  }
}

export async function submitWord() {
  if (state.isScoring || state.isRolling || state.isChecking) return;
  closeWildPicker();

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

  // Fetch definition in parallel with scoring animation
  const defPromise = fetchWordDefinition(calc.word);

  // Punchy left-to-right scoring chime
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
    await new Promise(r => setTimeout(r, 200));
    if (tile) tile.classList.remove('pop');
  }

  // Final bonus pop (Streak / Wordsmith / Master Crafter / Full Tray)
  if (calc.bonusSteps.length > 0) {
    document.getElementById('math-pts').textContent = calc.pts;
    document.getElementById('math-mult').textContent = calc.mult;
    document.getElementById('math-tot').textContent = calc.total;
    sfx.playChime(calc.steps.length + 1);
    await new Promise(r => setTimeout(r, 220));
  }

  state.score += calc.total;
  state.runScore += calc.total;
  if (calc.total > state.bestWordScore) {
    state.bestWord = calc.word;
    state.bestWordScore = calc.total;
  }
  state.playedWords.push(calc.word);
  state.turns--;

  // Hot Streak for 5+ letter words & +1 Reroll refund for 6+ letter words
  const isLong = calc.word.length >= 5;
  state.streak = isLong ? state.streak + 1 : 0;
  let rerollRefund = false;
  if (calc.isSixPlus) {
    state.rerolls++;
    rerollRefund = true;
  }

  const extras = [];
  if (calc.isFullTray) extras.push('✦ FULL TRAY!');
  if (rerollRefund) extras.push('+1 Reroll');
  if (state.streak >= 2) extras.push(`🔥 Streak ${state.streak}`);
  showToast(`+${calc.total} pts for ${calc.word}!${extras.length ? ' · ' + extras.join(' · ') : ''}`, 2500);

  // Show definition card above tray and in end modal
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
    d.wildLetter = null;
  });
  state.rackIds = [];
  state.isScoring = false;
  renderRack();

  // Check round clear / run victory / out of turns
  if (state.score >= state.target) {
    sfx.playVictory();
    recordHighScore({
      runScore: state.runScore,
      roundCleared: state.round,
      bestWord: state.bestWord,
      bestWordScore: state.bestWordScore
    });

    state.carryoverRerolls = Math.min(MAX_CARRYOVER_REROLLS, state.turns);
    const choices = rollPerkChoices(3);
    state.pendingPerks = choices.map(p => p.id);
    state.awaitingPerk = true;
    saveRun();

    const isRunWin = state.round === TOTAL_ROUNDS;
    openEndModal(true, isRunWin);
    updateHUD();
    return;
  }

  if (state.turns <= 0) {
    recordHighScore({
      runScore: state.runScore,
      roundCleared: Math.max(0, state.round - 1),
      bestWord: state.bestWord,
      bestWordScore: state.bestWordScore
    });
    clearSave();
    openEndModal(false, false);
    updateHUD();
    return;
  }

  // Next turn: roll all dice fresh (shared round rerolls carry across turns)
  renderRack();
  updateHUD();
  saveRun();
  setTimeout(() => triggerPhysicsRoll(false, true), 180);
}

export function rerollBoard() {
  if (state.isRolling || state.isScoring || state.isChecking) return;
  closeWildPicker();

  if (state.rerolls <= 0) {
    showToast('No rerolls left this round — spell 6+ letters for +1!');
    return;
  }

  const unlockedCount = state.dice.length - state.rackIds.length;
  if (unlockedCount <= 0) {
    showToast('Tap a rack tile to unlock dice you want to reroll');
    return;
  }

  state.rerolls--;
  const fullBoard = state.rackIds.length === 0;
  triggerPhysicsRoll(false, fullBoard);
  updateHUD();
  saveRun();
}
