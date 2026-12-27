// HUD updates, definition card, and End-of-Round / Run-Victory modal rendering

import { TOTAL_ROUNDS, getRoundConfig } from './constants.js?v=2.0.0';
import { state } from './state.js?v=2.0.0';

export function updateHUD() {
  const badge = document.getElementById('round-badge');
  if (badge) badge.textContent = `RND ${state.round} / ${TOTAL_ROUNDS}`;
  document.getElementById('score-now').textContent = state.score;
  document.getElementById('score-goal').textContent = state.target;
  document.getElementById('turns-val').textContent = state.turns;
  document.getElementById('rerolls-val').textContent = state.rerolls;

  const pct = Math.min(100, (state.score / state.target) * 100);
  document.getElementById('progress-fill').style.width = `${pct.toFixed(1)}%`;

  const played = document.getElementById('played-list');
  played.textContent = state.playedWords.length ? `Played: ${state.playedWords.join(', ')}` : 'Played: none';

  document.getElementById('btn-roll').disabled = state.isRolling || state.isScoring || state.isChecking || state.rerolls <= 0;
  document.getElementById('roll-lbl').textContent = state.rerolls > 0 ? `ROLL ALL (${state.rerolls})` : 'NO ROLLS';
}

export function showDefinitionCard(info) {
  state.lastDefinition = info || null;
  const card = document.getElementById('def-card');
  if (!card || !info) return;
  document.getElementById('def-word').textContent = info.word;
  document.getElementById('def-pos').textContent = info.partOfSpeech ? `(${info.partOfSpeech})` : '';
  document.getElementById('def-body').textContent = info.definition;
  card.classList.add('show');
}

export function hideDefinitionCard() {
  const card = document.getElementById('def-card');
  if (card) card.classList.remove('show');
}

export function syncEndModalDefinition() {
  const wrap = document.getElementById('end-def-box');
  if (!wrap) return;
  if (state.lastDefinition) {
    document.getElementById('end-def-word').textContent = state.lastDefinition.word;
    document.getElementById('end-def-pos').textContent = state.lastDefinition.partOfSpeech
      ? `(${state.lastDefinition.partOfSpeech})`
      : '';
    document.getElementById('end-def-body').textContent = state.lastDefinition.definition;
    wrap.style.display = 'flex';
  } else {
    wrap.style.display = 'none';
  }
}

export function openEndModal(won, runComplete = false) {
  const emojiEl = document.getElementById('end-emoji');
  const titleEl = document.getElementById('end-title');
  const subEl = document.getElementById('end-sub');
  const btnNext = document.getElementById('btn-next');
  const btnNew = document.getElementById('btn-new');

  if (won && runComplete) {
    emojiEl.textContent = '👑';
    titleEl.textContent = 'ALL 8 ROUNDS CLEARED!';
    subEl.textContent = `Mastered Round 8 with ${state.score} / ${state.target} pts and ${state.turns} turn(s) to spare!`;
    btnNext.style.display = 'none';
    btnNew.textContent = 'PLAY AGAIN (ROUND 1)';
  } else if (won) {
    const nextCfg = getRoundConfig(state.round + 1);
    emojiEl.textContent = '🏆';
    titleEl.textContent = `ROUND ${state.round} CLEARED!`;
    const nextHint = nextCfg.marked > 0
      ? `Up next: Round ${nextCfg.round} — ${nextCfg.target} pts · ${nextCfg.marked} marked ★ ${nextCfg.marked === 1 ? 'die' : 'dice'}.`
      : `Up next: Round ${nextCfg.round} — ${nextCfg.target} pts · build long words.`;
    subEl.textContent = `Scored ${state.score} / ${state.target} with ${state.turns} turn(s) left. ${nextHint}`;
    btnNext.style.display = 'block';
    btnNext.textContent = `NEXT ROUND (${state.round + 1} / ${TOTAL_ROUNDS}) →`;
    btnNew.textContent = 'NEW GAME (ROUND 1)';
  } else {
    emojiEl.textContent = '💀';
    titleEl.textContent = 'OUT OF TURNS';
    subEl.textContent = `Reached ${state.score} / ${state.target} in Round ${state.round}. Better luck next roll!`;
    btnNext.style.display = 'none';
    btnNew.textContent = 'TRY AGAIN (ROUND 1)';
  }

  syncEndModalDefinition();
  document.getElementById('modal-end').classList.add('open');
}
