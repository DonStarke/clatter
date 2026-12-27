// Core encounter lifecycle and turn actions (draw, submit, flush, reroll)

import { makeStarterPouch } from './constants.js?v=1.3.0';
import { state, elRack, showToast, shuffle } from './state.js?v=1.3.0';
import { sfx } from './audio.js?v=1.3.0';
import { rebuildTrayDice, triggerPhysicsRoll } from './physics.js?v=1.3.0';
import { computeScorePreview, renderRack } from './scoring.js?v=1.3.0';
import { updateHUD, openEndModal } from './ui.js?v=1.3.0';
import { saveRun, clearSave } from './save.js?v=1.3.0';

export function drawUpToSeven() {
  while (state.hand.length < 7) {
    if (state.pouch.length === 0) {
      if (state.discard.length === 0) break;
      state.pouch = shuffle(state.discard.splice(0));
    }
    const d = state.pouch.pop();
    d.locked = false;
    d.inRack = false;
    state.hand.push(d);
  }
}

export function startEncounter(num, autoRoll = true) {
  state.encounter = num;
  state.target = num === 1 ? 250 : Math.round(250 + (num - 1) * 190);
  state.score = 0;
  state.turns = 4;
  state.rerolls = 2;
  state.setTokens = 1;
  state.mode = 'spell';
  state.playedWords = [];
  state.rackIds = [];
  state.selectedRackId = null;

  // Return active & discarded dice to pouch for fresh encounter draw
  state.pouch = shuffle(
    state.pouch.concat(state.hand, state.discard).filter(d => !d.shattered)
  );
  state.hand = [];
  state.discard = [];
  drawUpToSeven();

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
  state.pouch = makeStarterPouch();
  state.hand = [];
  state.discard = [];
  startEncounter(1, autoRoll);
}

export async function submitWord() {
  if (!state.wordValid || state.isScoring || state.isRolling) return;
  const calc = computeScorePreview(state.rackIds);
  if (!calc.word) return;

  state.isScoring = true;
  state.mode = 'spell';
  updateHUD();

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

  state.score += calc.total;
  state.playedWords.push(calc.word);
  state.turns--;

  // Handle used dice -> Discard (and Glass 1/6 shatter check)
  const usedIds = new Set(state.rackIds);
  let shatteredCount = 0;
  const remaining = [];
  for (const d of state.hand) {
    if (usedIds.has(d.id)) {
      d.inRack = false;
      d.locked = false;
      if (d.material === 'glass' && Math.random() < 1 / 6) {
        d.shattered = true;
        shatteredCount++;
        sfx.playShatter();
      } else {
        state.discard.push(d);
      }
    } else {
      remaining.push(d);
    }
  }
  if (shatteredCount > 0) showToast(`Glass die shattered! (-${shatteredCount})`);
  else showToast(`+${calc.total} pts for ${calc.word}!`);

  state.hand = remaining;
  state.rackIds = [];
  state.selectedRackId = null;
  state.isScoring = false;

  // Check win / lose
  if (state.score >= state.target) {
    sfx.playVictory();
    saveRun();
    openEndModal(true);
    updateHUD();
    return;
  }
  if (state.turns <= 0) {
    clearSave();
    openEndModal(false);
    updateHUD();
    return;
  }

  // Next turn: redraw up to 7, reset rerolls, roll fresh
  state.rerolls = 2;
  drawUpToSeven();
  rebuildTrayDice();
  renderRack();
  updateHUD();
  saveRun();
  setTimeout(() => triggerPhysicsRoll(false), 180);
}

export function flushDice() {
  if (state.isRolling || state.isScoring || state.turns <= 0) return;
  sfx.playRattle();
  const kept = [];
  for (const d of state.hand) {
    if (d.locked) kept.push(d);
    else { d.inRack = false; state.discard.push(d); }
  }
  state.hand = kept;
  state.rackIds = [];
  state.selectedRackId = null;
  state.turns--;
  if (state.turns <= 0) {
    clearSave();
    openEndModal(false);
    updateHUD();
    return;
  }
  state.rerolls = 2;
  drawUpToSeven();
  rebuildTrayDice();
  renderRack();
  updateHUD();
  saveRun();
  showToast('Flushed unlocked dice (-1 Turn)');
  setTimeout(() => triggerPhysicsRoll(false), 140);
}

export function rerollUnlocked() {
  if (state.isRolling || state.isScoring || state.rerolls <= 0) {
    if (state.rerolls <= 0) showToast('No re-rolls left this turn');
    return;
  }
  state.rerolls--;
  triggerPhysicsRoll(true);
  updateHUD();
  saveRun();
}
