// Constants, version, Scrabble letter scores, 8-round progression, and fixed 7-die set

export const APP_VERSION = 'v2.0.0';

export const TOTAL_ROUNDS = 8;
export const TURNS_PER_ROUND = 4;
export const REROLLS_PER_TURN = 4;

// Standard Scrabble letter scores (Q is upgraded to QU)
export const LETTER_PTS = {
  A: 1, E: 1, I: 1, O: 1, U: 1, L: 1, N: 1, R: 1, S: 1, T: 1,
  D: 2, G: 2,
  B: 3, C: 3, M: 3, P: 3,
  F: 4, H: 4, V: 4, W: 4, Y: 4,
  K: 5,
  J: 8, X: 8,
  QU: 10, Q: 10, Z: 10
};

// Word length base points & multiplier (rewards crafting longer words)
export const LEN_TABLE = {
  2: { pts: 5,  mult: 1 },
  3: { pts: 10, mult: 1 },
  4: { pts: 20, mult: 2 },
  5: { pts: 35, mult: 3 },
  6: { pts: 55, mult: 4 },
  7: { pts: 80, mult: 6 },
  8: { pts: 95, mult: 7 }
};

// 8-round progression:
// Rounds 1-2: 0 marked dice (build long words)
// Rounds 3-4: 1 marked die required
// Rounds 5-6: 2 marked dice required
// Rounds 7-8: 3 marked dice required
export const ROUND_CONFIG = [
  { round: 1, target: 180, marked: 0, label: 'Long Words' },
  { round: 2, target: 260, marked: 0, label: 'Long Words' },
  { round: 3, target: 300, marked: 1, label: '1 Marked Die' },
  { round: 4, target: 360, marked: 1, label: '1 Marked Die' },
  { round: 5, target: 400, marked: 2, label: '2 Marked Dice' },
  { round: 6, target: 460, marked: 2, label: '2 Marked Dice' },
  { round: 7, target: 500, marked: 3, label: '3 Marked Dice' },
  { round: 8, target: 560, marked: 3, label: '3 Marked Dice' }
];

export function getRoundConfig(roundNum) {
  const idx = Math.max(0, Math.min(ROUND_CONFIG.length - 1, (roundNum || 1) - 1));
  return ROUND_CONFIG[idx];
}

// Balanced fixed 7-die wooden set covering all 26 letters (with QU replacing Q)
const TRAY_DICE_DEFS = [
  { id: 'd1', faces: ['A', 'E', 'I', 'O', 'U', 'E'] },
  { id: 'd2', faces: ['A', 'E', 'I', 'O', 'U', 'Y'] },
  { id: 'd3', faces: ['S', 'T', 'R', 'N', 'L', 'E'] },
  { id: 'd4', faces: ['S', 'T', 'R', 'N', 'D', 'A'] },
  { id: 'd5', faces: ['C', 'M', 'P', 'H', 'L', 'O'] },
  { id: 'd6', faces: ['D', 'G', 'B', 'F', 'W', 'I'] },
  { id: 'd7', faces: ['K', 'V', 'J', 'X', 'Z', 'QU'] }
];

export function makeTrayDice() {
  return TRAY_DICE_DEFS.map(d => ({
    id: d.id,
    faces: d.faces.slice(),
    topFace: Math.floor(Math.random() * 6),
    marked: false,
    inRack: false
  }));
}
