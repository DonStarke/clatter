// Scoring calculation, Gold ★ bonuses, 5+ letter streaks, Wild '?' support, and Word Rack UI

import { LETTER_PTS, LEN_TABLE } from './constants.js?v=3.0.0';
import { state, elRack } from './state.js?v=3.0.0';
import { getPerkModifiers } from './perks.js?v=3.0.0';
import { checkBritishScrabbleWord } from './dictionary.js?v=3.0.0';

export function getDieDisplayFace(die) {
  const raw = die.faces[die.topFace];
  if (raw === '?') return die.wildLetter || '?';
  return raw;
}

export function computeScorePreview(ids) {
  const mods = getPerkModifiers();
  const goldOnBoard = state.dice.reduce((acc, d) => acc + (d.marked ? 1 : 0), 0);

  if (ids.length === 0) {
    return {
      word: '',
      pts: 0,
      mult: 1,
      total: 0,
      steps: [],
      goldOnBoard,
      goldUsed: 0,
      goldMult: mods.goldMult,
      streakBonusMult: 0,
      longPerkMult: 0,
      isSixPlus: false,
      isFullTray: false,
      hasUnassignedWild: false,
      bonusSteps: []
    };
  }

  const dice = ids.map(id => state.dice.find(d => d.id === id)).filter(Boolean);
  const faces = dice.map(getDieDisplayFace);
  const word = faces.join('');
  const len = word.length;
  const hasUnassignedWild = dice.some(d => d.faces[d.topFace] === '?' && !d.wildLetter);

  const base = LEN_TABLE[len] || { pts: 140 + Math.max(0, len - 9) * 25, mult: 8 + Math.max(0, len - 9) };
  let pts = base.pts;
  let mult = base.mult;
  let goldUsed = 0;
  const steps = [];

  dice.forEach(d => {
    const raw = d.faces[d.topFace];
    const lp = (LETTER_PTS[raw] || 1) + mods.letterBonus;
    pts += lp;
    let label = `+${lp}P`;
    if (d.marked) {
      goldUsed++;
      mult += mods.goldMult;
      label = `+${lp}P +${mods.goldMult}×★`;
    }
    steps.push({ id: d.id, label, pts, mult });
  });

  const bonusSteps = [];

  // Hot Streak bonus (2nd+ consecutive 5+ letter word)
  const streakBonusMult = (len >= 5 && state.streak >= 1) ? Math.min(5, state.streak) : 0;
  if (streakBonusMult > 0) {
    mult += streakBonusMult;
    bonusSteps.push({ label: `🔥 STREAK +${streakBonusMult}×`, pts, mult });
  }

  // Wordsmith perk bonus for 5+ letter words
  const longPerkMult = len >= 5 ? mods.longWordMult : 0;
  if (longPerkMult > 0) {
    mult += longPerkMult;
    bonusSteps.push({ label: `🔥 WORDSMITH +${longPerkMult}×`, pts, mult });
  }

  // Master Crafter perk bonus for 6+ letter words
  const isSixPlus = len >= 6;
  if (isSixPlus && (mods.sixPlusPts > 0 || mods.sixPlusMult > 0)) {
    pts += mods.sixPlusPts;
    mult += mods.sixPlusMult;
    bonusSteps.push({ label: `👑 6+ BONUS`, pts, mult });
  }

  // Full Tray Bonus (7+ dice used — works great with both 7-die and 8-die trays!)
  const isFullTray = dice.length >= 7;
  if (isFullTray) {
    pts += 25;
    mult += 2;
    bonusSteps.push({ label: '✦ FULL TRAY +25P +2×', pts, mult });
  }

  return {
    word,
    pts,
    mult,
    total: pts * mult,
    steps,
    bonusSteps,
    goldOnBoard,
    goldUsed,
    goldMult: mods.goldMult,
    streakBonusMult,
    longPerkMult,
    isSixPlus,
    isFullTray,
    hasUnassignedWild
  };
}

/**
 * Validates a word ONLY when submitted by the player.
 * Gold ★ dice are a pure BONUS — never blocks submission!
 */
export async function validateSubmittedWord(word, ids) {
  if (word.length < 2) {
    return { valid: false, reason: 'Use at least 2 letters' };
  }
  const dice = ids.map(id => state.dice.find(d => d.id === id)).filter(Boolean);
  if (dice.some(d => d.faces[d.topFace] === '?' && !d.wildLetter)) {
    return { valid: false, reason: 'Pick a letter for your Wild ? die' };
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
  const streakPill = document.getElementById('streak-pill');

  document.getElementById('math-pts').textContent = calc.pts;
  document.getElementById('math-mult').textContent = calc.mult;
  document.getElementById('math-tot').textContent = calc.total;

  // Gold ★ bonus status pill
  if (markPill) {
    if (calc.goldUsed > 0) {
      markPill.className = 'mark-pill done';
      markPill.textContent = `★ +${calc.goldUsed * calc.goldMult}× BONUS!`;
    } else {
      markPill.className = 'mark-pill pending';
      markPill.textContent = `★ = +${calc.goldMult}× MULT`;
    }
  }

  // Hot Streak status pill
  if (streakPill) {
    if (state.streak > 0) {
      streakPill.className = 'streak-pill hot';
      streakPill.textContent = `🔥 STREAK ${state.streak}`;
    } else {
      streakPill.className = 'streak-pill';
      streakPill.textContent = '5+ = 🔥 STREAK';
    }
  }

  if (!calc.word) {
    dot.className = 'word-dot';
    txt.textContent = 'LOCK LETTERS TO SPELL';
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

  const tags = [];
  if (calc.isFullTray) tags.push('✦ FULL');
  else if (calc.isSixPlus) tags.push('+1 ROLL');
  if (calc.goldUsed > 0) tags.push('★');
  if (calc.streakBonusMult > 0) tags.push('🔥');

  txt.textContent = tags.length ? `${calc.word} · ${tags.join(' ')}` : calc.word;
  btnSub.disabled = state.isRolling || state.isScoring || calc.hasUnassignedWild;
  if (subLbl) subLbl.textContent = `SUBMIT (+${calc.total})`;
}

export function renderRack() {
  const mods = getPerkModifiers();
  elRack.innerHTML = '';

  if (state.rackIds.length === 0) {
    const span = document.createElement('span');
    span.className = 'rack-empty';
    span.textContent = 'Tap dice to LOCK & spell · Roll rerolls the rest · 6+ letters = +1 Reroll';
    elRack.appendChild(span);
    updateRackHeader();
    return;
  }

  state.rackIds.forEach(id => {
    const d = state.dice.find(x => x.id === id);
    if (!d) return;
    const raw = d.faces[d.topFace];
    const isWild = raw === '?';
    const face = getDieDisplayFace(d);
    const tile = document.createElement('div');
    tile.className = `rack-tile mat-wood${d.marked ? ' marked' : ''}${isWild ? ' wild' : ''}${face.length > 1 ? ' digraph' : ''}`;
    tile.dataset.id = id;
    tile.textContent = face;

    const pts = document.createElement('span');
    pts.className = 'rack-pts';
    pts.textContent = (LETTER_PTS[raw] || 1) + mods.letterBonus;
    tile.appendChild(pts);

    if (d.marked) {
      const tag = document.createElement('span');
      tag.className = 'rack-mark-tag';
      tag.textContent = `+${mods.goldMult}×★`;
      tile.appendChild(tag);
    } else if (isWild) {
      const tag = document.createElement('span');
      tag.className = 'rack-wild-tag';
      tag.textContent = 'WILD';
      tile.appendChild(tag);
    }
    elRack.appendChild(tile);
  });

  updateRackHeader();
}
