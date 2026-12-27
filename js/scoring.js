// Scoring calculation, dictionary validation, and word rack rendering

import { LETTER_PTS, LEN_TABLE, MAT_META } from './constants.js?v=1.3.0';
import { state, dictCache, elRack, showToast } from './state.js?v=1.3.0';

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

export async function validateWord(word) {
  if (word.length < 2) {
    state.wordValid = false;
    state.wordStatus = 'short';
    return;
  }
  if (state.playedWords.includes(word)) {
    state.wordValid = false;
    state.wordStatus = 'repeat';
    return;
  }
  if (state.dictMode === 'free') {
    state.wordValid = true;
    state.wordStatus = 'valid';
    return;
  }
  if (dictCache.has(word)) {
    state.wordValid = dictCache.get(word);
    state.wordStatus = state.wordValid ? 'valid' : 'invalid';
    return;
  }
  state.wordStatus = 'checking';
  updateRackHeader();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${word.toLowerCase()}`, { signal: ctrl.signal });
    clearTimeout(timer);
    const ok = res.ok;
    dictCache.set(word, ok);
    state.wordValid = ok;
    state.wordStatus = ok ? 'valid' : 'invalid';
  } catch (_) {
    // Graceful timeout fallback: accept word so game never stalls
    state.wordValid = true;
    state.wordStatus = 'valid';
    showToast('Dict offline — accepted word');
  }
}

export function updateRackHeader() {
  const calc = computeScorePreview(state.rackIds);
  const dot = document.getElementById('word-dot');
  const txt = document.getElementById('word-text');
  const btnSub = document.getElementById('btn-submit');

  document.getElementById('math-pts').textContent = calc.pts;
  document.getElementById('math-mult').textContent = calc.mult;
  document.getElementById('math-tot').textContent = calc.total;

  if (!calc.word) {
    dot.className = 'word-dot';
    txt.textContent = 'TAP DICE TO SPELL';
    btnSub.disabled = true;
    return;
  }

  if (state.wordStatus === 'checking') {
    dot.className = 'word-dot checking';
    txt.textContent = `${calc.word} ...`;
    btnSub.disabled = true;
  } else if (state.wordStatus === 'repeat') {
    dot.className = 'word-dot invalid';
    txt.textContent = `${calc.word} (USED)`;
    btnSub.disabled = true;
  } else if (state.wordStatus === 'short') {
    dot.className = 'word-dot';
    txt.textContent = `${calc.word} (2+ LETTERS)`;
    btnSub.disabled = true;
  } else if (state.wordValid) {
    dot.className = 'word-dot valid';
    txt.textContent = calc.word + (calc.word.length === 7 ? ' ★' : '');
    btnSub.disabled = state.isRolling || state.isScoring;
  } else {
    dot.className = 'word-dot invalid';
    txt.textContent = `${calc.word} (INVALID)`;
    btnSub.disabled = true;
  }
}

export async function renderRack() {
  elRack.innerHTML = '';
  if (state.rackIds.length === 0) {
    const span = document.createElement('span');
    span.className = 'rack-empty';
    span.textContent = 'Tap dice to spell • Use ◀ ▶ to reorder';
    elRack.appendChild(span);
    state.wordValid = false;
    state.wordStatus = 'idle';
    updateRackHeader();
    return;
  }

  state.rackIds.forEach(id => {
    const d = state.hand.find(x => x.id === id);
    if (!d) return;
    const meta = MAT_META[d.material] || MAT_META.wood;
    const tile = document.createElement('div');
    tile.className = `rack-tile ${meta.css} ${state.selectedRackId === id ? 'selected' : ''}`;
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

  const calc = computeScorePreview(state.rackIds);
  await validateWord(calc.word);
  updateRackHeader();
}
