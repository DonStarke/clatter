// HUD updates, definition card, die info pop-up, and modal rendering (Pouch, End Encounter)

import { LETTER_PTS, MAT_META } from './constants.js?v=1.5.1';
import { state, elModeBanner } from './state.js?v=1.5.1';

export function updateHUD() {
  document.getElementById('enc-badge').textContent = `ENC ${state.encounter}`;
  document.getElementById('score-now').textContent = state.score;
  document.getElementById('score-goal').textContent = state.target;
  document.getElementById('turns-val').textContent = state.turns;
  document.getElementById('rerolls-val').textContent = state.rerolls;
  document.getElementById('pouch-cnt').textContent = state.pouch.length;
  document.getElementById('discard-cnt').textContent = state.discard.length;

  const pct = Math.min(100, (state.score / state.target) * 100);
  document.getElementById('progress-fill').style.width = `${pct.toFixed(1)}%`;

  const played = document.getElementById('played-list');
  played.textContent = state.playedWords.length ? `Played: ${state.playedWords.join(', ')}` : 'Played: none';

  document.getElementById('btn-lock').classList.toggle('active-lock', state.mode === 'lock');
  document.getElementById('btn-roll').disabled = state.isRolling || state.isScoring || state.isChecking || state.rerolls <= 0;
  document.getElementById('roll-lbl').textContent = state.rerolls > 0 ? `ROLL (${state.rerolls})` : 'NO ROLLS';

  if (state.mode === 'lock') {
    elModeBanner.className = 'mode-banner show lock';
    elModeBanner.textContent = 'LOCK MODE: Tap dice to lock/unlock';
  } else {
    elModeBanner.className = 'mode-banner';
  }
}

export function showDieInfoTip(die) {
  const tip = document.getElementById('die-info-tip');
  if (!tip || !die) return;
  const meta = MAT_META[die.material] || MAT_META.wood;
  const letter = die.faces[die.topFace];
  const pts = LETTER_PTS[letter] || 1;
  document.getElementById('die-info-title').textContent = `${meta.icon} ${meta.label} Die · ${letter} (${pts} pt${pts === 1 ? '' : 's'})`;
  document.getElementById('die-info-desc').textContent = meta.desc;
  tip.classList.add('show');
}

export function hideDieInfoTip() {
  const tip = document.getElementById('die-info-tip');
  if (tip) tip.classList.remove('show');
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

export function openPouchModal() {
  const box = document.getElementById('pouch-scroll');
  box.innerHTML = '';

  const groups = [
    { title: 'In Tray', items: state.hand.filter(d => !d.shattered) },
    { title: 'In Bag (Next Draw)', items: state.pouch.filter(d => !d.shattered) },
    { title: 'In Discard', items: state.discard.filter(d => !d.shattered) },
    { title: 'Shattered', items: state.hand.concat(state.pouch, state.discard).filter(d => d.shattered) }
  ];

  groups.forEach(group => {
    if (!group.items.length) return;
    const hdr = document.createElement('div');
    hdr.className = 'pouch-group-hdr';
    hdr.textContent = `${group.title} (${group.items.length})`;
    box.appendChild(hdr);

    group.items.forEach(d => {
      const meta = MAT_META[d.material] || MAT_META.wood;
      const item = document.createElement('div');
      item.className = 'pouch-item';
      item.innerHTML = `
        <div class="pouch-item-head">
          <span>${meta.icon} ${d.name} (${meta.label})</span>
          <span style="color:#94a3b8;">${meta.tag || 'Base'}</span>
        </div>
        <div class="pouch-faces">
          ${d.faces.map(f => `<div class="pouch-face ${meta.css}">${f}</div>`).join('')}
        </div>
      `;
      box.appendChild(item);
    });
  });

  document.getElementById('modal-pouch').classList.add('open');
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

export function openEndModal(won) {
  document.getElementById('end-emoji').textContent = won ? '🏆' : '💀';
  document.getElementById('end-title').textContent = won ? 'ENCOUNTER CLEARED!' : 'OUT OF TURNS';
  document.getElementById('end-sub').textContent = won
    ? `Scored ${state.score} / ${state.target} with ${state.turns} turn(s) left.`
    : `Reached ${state.score} / ${state.target}. Better luck next roll!`;
  syncEndModalDefinition();
  document.getElementById('btn-next').style.display = won ? 'block' : 'none';
  document.getElementById('modal-end').classList.add('open');
}
