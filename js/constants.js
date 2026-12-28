// Constants, version, Scrabble letter scores, 5-round + Endless progression, and friendly 7-die set

export const APP_VERSION = 'v3.0.0';

export const TOTAL_ROUNDS = 5;
export const TURNS_PER_ROUND = 4;
export const REROLLS_PER_ROUND = 6;
export const MAX_CARRYOVER_REROLLS = 2;

// Standard Scrabble letter scores (QU = 10, Wild ? = 2)
export const LETTER_PTS = {
  A: 1, E: 1, I: 1, O: 1, U: 1, L: 1, N: 1, R: 1, S: 1, T: 1,
  D: 2, G: 2, '?': 2,
  B: 3, C: 3, M: 3, P: 3,
  F: 4, H: 4, V: 4, W: 4, Y: 4,
  K: 5,
  J: 8, X: 8,
  QU: 10, Q: 10, Z: 10
};

// Word length base points & multiplier (strongly rewards crafting long words)
export const LEN_TABLE = {
  2: { pts: 5,   mult: 1 },
  3: { pts: 12,  mult: 1 },
  4: { pts: 24,  mult: 2 },
  5: { pts: 40,  mult: 3 },
  6: { pts: 62,  mult: 4 },
  7: { pts: 90,  mult: 6 },
  8: { pts: 115, mult: 7 },
  9: { pts: 140, mult: 8 }
};

// 5-round winnable arcade run (clear Round 5 to win, then optional Endless Mode)
export const ROUND_CONFIG = [
  { round: 1, target: 220,  goldCount: 1, label: 'Warm Up',     isEndless: false },
  { round: 2, target: 380,  goldCount: 1, label: 'Heating Up',  isEndless: false },
  { round: 3, target: 580,  goldCount: 1, label: 'Big Words',   isEndless: false },
  { round: 4, target: 820,  goldCount: 2, label: 'Double Gold', isEndless: false },
  { round: 5, target: 1100, goldCount: 2, label: 'Final Round', isEndless: false }
];

export function getRoundConfig(roundNum) {
  const r = Math.max(1, Math.floor(roundNum || 1));
  if (r <= ROUND_CONFIG.length) {
    return ROUND_CONFIG[r - 1];
  }
  const extra = r - TOTAL_ROUNDS;
  const target = 1100 + extra * 380 + extra * (extra - 1) * 55;
  return {
    round: r,
    target,
    goldCount: 2,
    label: `Endless ${extra}`,
    isEndless: true
  };
}

// Balanced, friendly 7-die wooden set tuned for 5-7+ letter words, with a Wild '?' face on d7
const TRAY_DICE_DEFS = [
  { id: 'd1', faces: ['A', 'E', 'I', 'O', 'U', 'E'] },
  { id: 'd2', faces: ['A', 'E', 'I', 'O', 'U', 'Y'] },
  { id: 'd3', faces: ['S', 'T', 'R', 'N', 'L', 'E'] },
  { id: 'd4', faces: ['S', 'T', 'R', 'N', 'D', 'A'] },
  { id: 'd5', faces: ['C', 'M', 'P', 'H', 'L', 'O'] },
  { id: 'd6', faces: ['D', 'G', 'B', 'F', 'R', 'I'] },
  { id: 'd7', faces: ['?', 'K', 'V', 'W', 'Z', 'QU'] }
];

export function makeTrayDice() {
  return TRAY_DICE_DEFS.map(d => ({
    id: d.id,
    faces: d.faces.slice(),
    topFace: Math.floor(Math.random() * 6),
    marked: false,
    inRack: false,
    wildLetter: null
  }));
}

export function makeEighthDie() {
  return {
    id: 'd8',
    faces: ['E', 'A', 'S', 'T', 'R', '?'],
    topFace: Math.floor(Math.random() * 6),
    marked: false,
    inRack: false,
    wildLetter: null
  };
}
