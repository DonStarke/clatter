// Scoring calculation, marked-dice enforcement, submit-only validation, and word rack rendering

import { LETTER_PTS, LEN_TABLE } from './constants.js?v=2.0.0';
import { state, elRack } from './state.js?v=2.0.0';
import { checkBritishScrabbleWord } from './dictionary.js?v=2.0.0';

export function computeScorePreview(ids) {
  const markedTotal = state.dice.reduce((acc, d) => acc + (d.marked ? 1 : 0), 0);
  if (ids.length === 0) {
    return {
      word: '',
      pts: 0,
      mult: 1,
      total: 0,
      steps: [],
      markedTotal,
      markedUsed: 0,
      hasAllMarks: markedTotal === 0,
      isFullTray: false
    };
  }

  const dice = ids.map(id => state.dice.find(d => d.id === id)).filter(Boolean);
  const word = dice.map(d => d.faces[d.topFace]).join('');
  const len = word.length;
  const base = LEN_TABLE[len] || { pts: 80 + (len - 7) * 15, mult: 6 + (len - 7) };
  let pts = base.pts;
  let mult = base.mult;
  let markedUsed = 0;
  const steps = [];

  dice.forEach(d => {
    const face = d.faces[d.topFace];
    const lp = LETTER_PTS[face] || 1;
    pts += lp;
    if (d.marked) markedUsed++;
    steps.push({ id: d.id, label: `+${lp}P`, pts, mult });
  });

  // Full Tray Bonus (all 7 dice used)
  const isFullTray = state.dice.length > 0 && dice.length === state.dice.length;
  if (isFullTray) {
    pts += 20;
    mult += 2;
  }

  return {
    word,
    pts,
    mult,
    total: pts * mult,
    steps,
    markedTotal,
    markedUsed,
    hasAllMarks: markedUsed >= markedTotal,
    isFullTray
  };
}

/**
 * Validates a word ONLY when submitted by the player.
 * Never reveals dictionary validity while the player is spelling in the rack.
 */
export async function validateSubmittedWord(word, ids) {
  if (word.length < 2) {
    return { valid: false, reason: 'Use at least 2 letters' };
  }

  const markedDice = state.dice.filter(d => d.marked);
  if (markedDice.length > 0) {
    const usedSet = new Set(ids);
    const missing = markedDice.filter(d => !usedSet.has(d.id));
    if (missing.length > 0) {
      return {
        valid: false,
        reason: `Must include all ${markedDice.length} marked ${markedDice.length === 1 ? 'die' : 'dice'} (★)`
      };
    }
  }

  if (state.playedWords.includes(word)) {
    return { valid: false, reason: `"${word}" was already played this round` };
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
  const markPill = document.getElementById('mark-pill');

  document.getElementById('math-pts').textContent = calc.pts;
  document.getElementById('math-mult').textContent = calc.mult;
  document.getElementById('math-tot').textContent = calc.total;

  // Keep marked-dice status pill live as the player builds a word
  if (markPill) {
    if (state.requiredMarks <= 0) {
      markPill.className = 'mark-pill free';
      markPill.textContent = 'LONG WORDS';
    } else if (state.isRolling || calc.markedTotal === 0) {
      markPill.className = 'mark-pill pending';
      markPill.textContent = `★ USE ${state.requiredMarks}`;
    } else if (calc.hasAllMarks) {
      markPill.className = 'mark-pill done';
      markPill.textContent = `★ ${calc.markedUsed}/${calc.markedTotal} READY`;
    } else {
      markPill.className = 'mark-pill pending';
      markPill.textContent = `★ ${calc.markedUsed}/${calc.markedTotal} MARKED`;
    }
  }

  if (!calc.word) {
    dot.className = 'word-dot';
    txt.textContent = state.requiredMarks > 0
      ? `INCLUDE ${state.requiredMarks} MARKED ★`
      : 'TAP DICE TO SPELL';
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

  dot.className = 'word-dot';
  if (calc.word.length < 2) {
    txt.textContent = `${calc.word} (2+ LETTERS)`;
    btnSub.disabled = true;
    if (subLbl) subLbl.textContent = 'SUBMIT WORD';
    return;
  }

  txt.textContent = calc.word + (calc.isFullTray ? ' ✦ FULL' : '');

  if (!calc.hasAllMarks) {
    btnSub.disabled = true;
    if (subLbl) subLbl.textContent = `NEED ★ (${calc.markedUsed}/${calc.markedTotal})`;
    return;
  }

  btnSub.disabled = state.isRolling || state.isScoring;
  if (subLbl) subLbl.textContent = 'SUBMIT WORD';
}

export function renderRack() {
  elRack.innerHTML = '';
  if (state.rackIds.length === 0) {
    const span = document.createElement('span');
    span.className = 'rack-empty';
    span.textContent = state.requiredMarks > 0
      ? `Tap dice to spell · Must use all ${state.requiredMarks} gold ★ ${state.requiredMarks === 1 ? 'die' : 'dice'}`
      : 'Tap dice to spell · Tap a tile to remove it & later letters';
    elRack.appendChild(span);
    updateRackHeader();
    return;
  }

  state.rackIds.forEach(id => {
    const d = state.dice.find(x => x.id === id);
    if (!d) return;
    const face = d.faces[d.topFace];
    const tile = document.createElement('div');
    tile.className = `rack-tile mat-wood${d.marked ? ' marked' : ''}${face.length > 1 ? ' digraph' : ''}`;
    tile.dataset.id = id;
    tile.textContent = face;

    const pts = document.createElement('span');
    pts.className = 'rack-pts';
    pts.textContent = LETTER_PTS[face] || 1;
    tile.appendChild(pts);

    if (d.marked) {
      const tag = document.createElement('span');
      tag.className = 'rack-mark-tag';
      tag.textContent = '★';
      tile.appendChild(tag);
    }
    elRack.appendChild(tile);
  });

  updateRackHeader();
}
