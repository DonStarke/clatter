// Scoring calculation, submit-only word validation, and word rack rendering

import { LETTER_PTS, LEN_TABLE, MAT_META } from './constants.js?v=1.4.0';
import { state, elRack } from './state.js?v=1.4.0';
import { checkBritishScrabbleWord } from './dictionary.js?v=1.4.0';

export function computeScorePreview(ids) {
  if (ids.length === 0) return { word: '', pts: 0, mult: 1, total: 0, steps: [] };
  const dice = ids.map(id => state.hand.find(d => d.id === id)).filter(Boolean);
  const word = dice.map(d => d.faces[d.topFace]).join('');
  const len = word.length;
  const base = LEN_TABLE[len] || { pts: 80 + (len - 7) * 15, mult: 6 + (len - 7) };
  let pts = base.pts;
  let mult = base.mult;
  const steps = [];

  dice.forEach((d, idx) => {
    const letter = d.faces[d.topFace];
    const lp = LETTER_PTS[letter] || 1;
    pts += lp;
    const tags = [`+${lp}P`];

    if (d.material === 'ivory') { pts += 15; tags.push('+15P'); }
    else if (d.material === 'brass') { mult += 4; tags.push('+4M'); }
    else if (d.material === 'glass') { mult *= 2; tags.push('×2M'); }
    else if (d.material === 'magnet') {
      const adj = (idx > 0 ? 1 : 0) + (idx < dice.length - 1 ? 1 : 0);
      if (adj > 0) { pts += adj * 10; tags.push(`+${adj * 10}P`); }
    }
    steps.push({ id: d.id, label: tags.join(' '), pts, mult });
  });

  // Full Tray Bonus (7 dice)
  if (dice.length === 7) {
    pts += 20;
    mult += 2;
  }
  return { word, pts, mult, total: pts * mult, steps };
}

/**
 * Validates a word ONLY when submitted by the player.
 * Never reveals validity while the player is spelling in the rack.
 */
export async function validateSubmittedWord(word) {
  if (word.length < 2) {
    return { valid: false, reason: 'Use at least 2 letters' };
  }
  if (state.playedWords.includes(word)) {
    return { valid: false, reason: `"${word}" was already played` };
  }
  if (state.dictMode === 'free') {
    return { valid: true, source: 'free' };
  }
  const res = await checkBritishScrabbleWord(word);
  if (!res.valid) {
    return { valid: false, reason: `"${word}" is not in the British Scrabble dictionary` };
  }
  return { valid: true, source: res.source };
}

export function shakeRackCard() {
  const card = document.getElementById('rack-card');
  if (!card) return;
  card.classList.remove('shake');
  // Force reflow so rapid retries retrigger animation
  void card.offsetWidth;
  card.classList.add('shake');
  setTimeout(() => card.classList.remove('shake'), 380);
}

export function updateRackHeader() {
  const calc = computeScorePreview(state.rackIds);
  const dot = document.getElementById('word-dot');
  const txt = document.getElementById('word-text');
  const btnSub = document.getElementById('btn-submit');
  const subLbl = document.getElementById('submit-lbl');

  document.getElementById('math-pts').textContent = calc.pts;
  document.getElementById('math-mult').textContent = calc.mult;
  document.getElementById('math-tot').textContent = calc.total;

  if (!calc.word) {
    dot.className = 'word-dot';
    txt.textContent = 'TAP DICE TO SPELL';
    btnSub.disabled = true;
    if (subLbl) subLbl.textContent = 'SUBMIT WORD';
    return;
  }

  if (state.isChecking) {
    dot.className = 'word-dot checking';
    txt.textContent = `${calc.word} ...`;
    btnSub.disabled = true;
    if (subLbl) subLbl.textContent = 'CHECKING...';
    return;
  }

  // Keep dot neutral — never hint whether the word exists until submitted
  dot.className = 'word-dot';
  txt.textContent = calc.word.length < 2
    ? `${calc.word} (2+ LETTERS)`
    : calc.word + (calc.word.length === 7 ? ' ★' : '');
  btnSub.disabled = calc.word.length < 2 || state.isRolling || state.isScoring;
  if (subLbl) subLbl.textContent = 'SUBMIT WORD';
}

export function renderRack() {
  elRack.innerHTML = '';
  if (state.rackIds.length === 0) {
    const span = document.createElement('span');
    span.className = 'rack-empty';
    span.textContent = 'Tap dice to spell · Tap a tile to remove it & later letters';
    elRack.appendChild(span);
    updateRackHeader();
    return;
  }

  state.rackIds.forEach(id => {
    const d = state.hand.find(x => x.id === id);
    if (!d) return;
    const meta = MAT_META[d.material] || MAT_META.wood;
    const tile = document.createElement('div');
    tile.className = `rack-tile ${meta.css}`;
    tile.dataset.id = id;
    const letter = d.faces[d.topFace];
    tile.textContent = letter;

    const pts = document.createElement('span');
    pts.className = 'rack-pts';
    pts.textContent = LETTER_PTS[letter] || 1;
    tile.appendChild(pts);

    if (meta.tag) {
      const tag = document.createElement('span');
      tag.className = 'rack-mat-tag';
      tag.textContent = meta.tag;
      tile.appendChild(tag);
    }
    elRack.appendChild(tile);
  });

  updateRackHeader();
}
