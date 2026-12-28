// HUD updates, Wild letter picker, Active Perks viewer, definition card, and End-of-Round / Perk modal

import { TOTAL_ROUNDS, getRoundConfig } from './constants.js?v=3.0.0';
import { state } from './state.js?v=3.0.0';
import { getPerkDef, getPerkCount } from './perks.js?v=3.0.0';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

let wildPickCallback = null;
let wildCancelCallback = null;
let perkChoiceHandler = null;

export function setPerkChoiceHandler(fn) {
  perkChoiceHandler = fn;
}

export function initWildPickerUI() {
  const grid = document.getElementById('wild-grid');
  const btnCancel = document.getElementById('btn-wild-cancel');
  if (!grid) return;

  grid.innerHTML = '';
  ALPHABET.forEach(letter => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn wild-key${VOWELS.has(letter) ? ' vowel' : ''}`;
    btn.textContent = letter;
    btn.dataset.letter = letter;
    grid.appendChild(btn);
  });

  grid.addEventListener('click', (e) => {
    const btn = e.target.closest('.wild-key');
    if (!btn) return;
    const cb = wildPickCallback;
    closeWildPicker();
    if (cb) cb(btn.dataset.letter);
  });

  if (btnCancel) {
    btnCancel.addEventListener('click', () => {
      const cb = wildCancelCallback;
      closeWildPicker();
      if (cb) cb();
    });
  }
}

export function openWildPicker(onPick, onCancel = null) {
  const el = document.getElementById('wild-picker');
  if (!el) return;
  wildPickCallback = onPick;
  wildCancelCallback = onCancel;
  el.classList.add('open');
}

export function closeWildPicker() {
  const el = document.getElementById('wild-picker');
  if (el) el.classList.remove('open');
  wildPickCallback = null;
  wildCancelCallback = null;
}

export function updateHUD() {
  const badge = document.getElementById('round-badge');
  if (badge) {
    if (state.round > TOTAL_ROUNDS) {
      badge.textContent = `ENDLESS ${state.round}`;
      badge.classList.add('endless');
    } else {
      badge.textContent = `RND ${state.round} / ${TOTAL_ROUNDS}`;
      badge.classList.remove('endless');
    }
  }

  document.getElementById('score-now').textContent = state.score;
  document.getElementById('score-goal').textContent = state.target;
  document.getElementById('turns-val').textContent = state.turns;
  document.getElementById('rerolls-val').textContent = state.rerolls;

  const turnsBox = document.getElementById('turns-box');
  if (turnsBox) {
    const lastTurnDanger = state.turns === 1 && state.score < state.target;
    turnsBox.classList.toggle('danger', lastTurnDanger);
  }
  const rerollsBox = document.getElementById('rerolls-box');
  if (rerollsBox) {
    rerollsBox.classList.toggle('low', state.rerolls <= 1);
  }

  const pct = Math.min(100, (state.score / state.target) * 100);
  document.getElementById('progress-fill').style.width = `${pct.toFixed(1)}%`;

  const played = document.getElementById('played-list');
  played.textContent = state.playedWords.length ? `Played: ${state.playedWords.join(', ')}` : 'Played: none';

  const perkBtn = document.getElementById('btn-perks');
  if (perkBtn) {
    perkBtn.textContent = `⚡ ${state.perks.length}`;
    perkBtn.classList.toggle('has-perks', state.perks.length > 0);
  }

  // Dynamic Lock & Chase Roll button label
  const unlockedCount = Math.max(0, state.dice.length - state.rackIds.length);
  const btnRoll = document.getElementById('btn-roll');
  const rollLbl = document.getElementById('roll-lbl');

  const canRoll = !state.isRolling && !state.isScoring && !state.isChecking && state.rerolls > 0 && unlockedCount > 0;
  btnRoll.disabled = !canRoll;

  if (state.rerolls <= 0) {
    rollLbl.textContent = 'NO REROLLS';
  } else if (unlockedCount <= 0) {
    rollLbl.textContent = 'ALL LOCKED';
  } else if (state.rackIds.length === 0) {
    rollLbl.textContent = `ROLL ALL (${state.rerolls})`;
  } else {
    rollLbl.textContent = `ROLL ${unlockedCount} (${state.rerolls})`;
  }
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

export function openActivePerksModal() {
  const list = document.getElementById('active-perks-list');
  const modal = document.getElementById('modal-perks');
  if (!list || !modal) return;

  list.innerHTML = '';
  if (state.perks.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'active-perks-empty';
    empty.textContent = 'No upgrades yet — clear Round 1 to pick your first upgrade!';
    list.appendChild(empty);
  } else {
    const seen = new Set();
    state.perks.forEach(pid => {
      if (seen.has(pid)) return;
      seen.add(pid);
      const def = getPerkDef(pid);
      if (!def) return;
      const cnt = getPerkCount(pid);
      const row = document.createElement('div');
      row.className = 'active-perk-row';
      row.innerHTML = `
        <span class="active-perk-emoji">${def.emoji}</span>
        <div class="active-perk-info">
          <div class="active-perk-name">${def.name}${cnt > 1 ? ` ×${cnt}` : ''}</div>
          <div class="active-perk-desc">${def.desc}</div>
        </div>
      `;
      list.appendChild(row);
    });
  }
  modal.classList.add('open');
}

export function openEndModal(won, isRunWin = false) {
  const emojiEl = document.getElementById('end-emoji');
  const titleEl = document.getElementById('end-title');
  const subEl = document.getElementById('end-sub');
  const statsEl = document.getElementById('end-stats');
  const perkBox = document.getElementById('perk-picker');
  const perkHdr = document.getElementById('perk-picker-hdr');
  const perkChoicesEl = document.getElementById('perk-choices');
  const btnNext = document.getElementById('btn-next');
  const btnNew = document.getElementById('btn-new');

  perkChoicesEl.innerHTML = '';
  statsEl.style.display = 'none';
  perkBox.style.display = 'none';
  btnNext.style.display = 'none';

  const nextCfg = getRoundConfig(state.round + 1);
  const carryNote = state.carryoverRerolls > 0
    ? ` (+${state.carryoverRerolls} bonus reroll${state.carryoverRerolls === 1 ? '' : 's'} carried over!)`
    : '';

  if (won) {
    if (isRunWin) {
      emojiEl.textContent = '👑';
      titleEl.textContent = 'YOU BEAT CLATTER!';
      subEl.textContent = `Cleared Round 5 with ${state.score} / ${state.target} pts!${carryNote}`;
      statsEl.style.display = 'flex';
      statsEl.innerHTML = `
        <div class="stat-pill"><span>Run Score</span><strong>${state.runScore.toLocaleString()}</strong></div>
        <div class="stat-pill"><span>Best Word</span><strong>${state.bestWord || '—'}${state.bestWordScore ? ` (${state.bestWordScore})` : ''}</strong></div>
      `;
      perkHdr.textContent = `KEEP GOING IN ENDLESS (RND ${nextCfg.round} · ${nextCfg.target} PTS)? PICK AN UPGRADE:`;
      btnNew.textContent = 'PLAY AGAIN (ROUND 1)';
    } else {
      emojiEl.textContent = state.round > TOTAL_ROUNDS ? '🌟' : '🏆';
      titleEl.textContent = `ROUND ${state.round} CLEARED!`;
      subEl.textContent = `Scored ${state.score} / ${state.target} pts.${carryNote} Up next: Round ${nextCfg.round} (${nextCfg.target} pts).`;
      perkHdr.textContent = `CHOOSE 1 UPGRADE FOR ROUND ${nextCfg.round}`;
      btnNew.textContent = 'RESTART (ROUND 1)';
    }

    const offered = state.pendingPerks.map(getPerkDef).filter(Boolean);
    if (offered.length > 0) {
      perkBox.style.display = 'flex';
      offered.forEach(def => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'btn perk-card';
        const owned = getPerkCount(def.id);
        card.innerHTML = `
          <span class="perk-emoji">${def.emoji}</span>
          <span class="perk-copy">
            <span class="perk-name">${def.name}${owned > 0 ? ` (Lv.${owned + 1})` : ''}</span>
            <span class="perk-desc">${def.desc}</span>
          </span>
          <span class="perk-arrow">→</span>
        `;
        card.addEventListener('click', () => {
          if (perkChoiceHandler) perkChoiceHandler(def.id);
        });
        perkChoicesEl.appendChild(card);
      });
    } else {
      // Fallback if all perks are maxed out deep in Endless Mode
      btnNext.style.display = 'block';
      btnNext.textContent = `NEXT ROUND (${nextCfg.round}) →`;
    }
  } else {
    emojiEl.textContent = '💀';
    titleEl.textContent = state.round > TOTAL_ROUNDS ? `ENDLESS ENDED (RND ${state.round})` : 'OUT OF TURNS';
    subEl.textContent = `Reached ${state.score} / ${state.target} pts in Round ${state.round}.`;
    statsEl.style.display = 'flex';
    statsEl.innerHTML = `
      <div class="stat-pill"><span>Run Score</span><strong>${state.runScore.toLocaleString()}</strong></div>
      <div class="stat-pill"><span>Best Word</span><strong>${state.bestWord || '—'}${state.bestWordScore ? ` (${state.bestWordScore})` : ''}</strong></div>
    `;
    btnNew.textContent = 'TRY AGAIN (ROUND 1)';
  }

  syncEndModalDefinition();
  document.getElementById('modal-end').classList.add('open');
}
