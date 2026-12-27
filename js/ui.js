// HUD updates and modal rendering (Set Face, Pouch, End Encounter)

import { LETTER_PTS, MAT_META } from './constants.js?v=1.3.1';
import { state, elModeBanner } from './state.js?v=1.3.1';

export function updateHUD() {
  document.getElementById('enc-badge').textContent = `ENC ${state.encounter}`;
  document.getElementById('score-now').textContent = state.score;
  document.getElementById('score-goal').textContent = state.target;
  document.getElementById('turns-val').textContent = state.turns;
  document.getElementById('rerolls-val').textContent = state.rerolls;
  document.getElementById('set-val').textContent = state.setTokens;
  document.getElementById('pouch-cnt').textContent = state.pouch.length;
  document.getElementById('discard-cnt').textContent = state.discard.length;

  const pct = Math.min(100, (state.score / state.target) * 100);
  document.getElementById('progress-fill').style.width = `${pct.toFixed(1)}%`;

  const played = document.getElementById('played-list');
  played.textContent = state.playedWords.length ? `Played: ${state.playedWords.join(', ')}` : 'Played: none';

  document.getElementById('btn-lock').classList.toggle('active-lock', state.mode === 'lock');
  document.getElementById('btn-set').classList.toggle('active-set', state.mode === 'set');
  document.getElementById('btn-set').disabled = state.setTokens <= 0;
  document.getElementById('btn-roll').disabled = state.isRolling || state.isScoring || state.rerolls <= 0;
  document.getElementById('roll-lbl').textContent = state.rerolls > 0 ? `ROLL (${state.rerolls})` : 'NO ROLLS';

  if (state.mode === 'lock') {
    elModeBanner.className = 'mode-banner show lock';
    elModeBanner.textContent = 'LOCK MODE: Tap dice to lock/unlock';
  } else if (state.mode === 'set') {
    elModeBanner.className = 'mode-banner show set';
    elModeBanner.textContent = 'SET MODE: Tap a die to pick its face';
  } else {
    elModeBanner.className = 'mode-banner';
  }
}

export function openSetModal(dieId) {
  const die = state.hand.find(d => d.id === dieId);
  if (!die) return;
  state.setTargetId = dieId;
  const grid = document.getElementById('set-grid');
  grid.innerHTML = '';
  const meta = MAT_META[die.material] || MAT_META.wood;
  die.faces.forEach((ltr, idx) => {
    const b = document.createElement('button');
    b.className = `btn set-choice ${meta.css}`;
    b.dataset.face = String(idx);
    b.innerHTML = `${ltr}<span class="rack-pts">${LETTER_PTS[ltr] || 1}</span>`;
    grid.appendChild(b);
  });
  document.getElementById('modal-set').classList.add('open');
}

export function openPouchModal() {
  const box = document.getElementById('pouch-scroll');
  box.innerHTML = '';
  const all = state.hand.concat(state.pouch, state.discard);
  all.forEach(d => {
    const meta = MAT_META[d.material] || MAT_META.wood;
    const loc = d.shattered ? 'SHATTERED' : state.hand.includes(d) ? 'TRAY' : state.pouch.includes(d) ? 'POUCH' : 'DISCARD';
    const item = document.createElement('div');
    item.className = 'pouch-item';
    item.innerHTML = `
      <div class="pouch-item-head">
        <span>${d.name} (${meta.label})</span>
        <span style="color:#94a3b8;">${loc}</span>
      </div>
      <div class="pouch-faces">
        ${d.faces.map(f => `<div class="pouch-face ${meta.css}">${f}</div>`).join('')}
      </div>
    `;
    box.appendChild(item);
  });
  document.getElementById('modal-pouch').classList.add('open');
}

export function openEndModal(won) {
  document.getElementById('end-emoji').textContent = won ? '🏆' : '💀';
  document.getElementById('end-title').textContent = won ? 'ENCOUNTER CLEARED!' : 'OUT OF TURNS';
  document.getElementById('end-sub').textContent = won
    ? `Scored ${state.score} / ${state.target} with ${state.turns} turn(s) left.`
    : `Reached ${state.score} / ${state.target}. Better luck next roll!`;
  document.getElementById('btn-next').style.display = won ? 'block' : 'none';
  document.getElementById('modal-end').classList.add('open');
}
