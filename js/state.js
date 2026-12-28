// Shared game state, DOM element references, and toast utility

import { TURNS_PER_ROUND, REROLLS_PER_ROUND } from './constants.js?v=3.0.0';

export const state = {
  round: 1,
  target: 220,
  goldCount: 1,
  score: 0,
  runScore: 0,
  bestWord: '',
  bestWordScore: 0,
  turns: TURNS_PER_ROUND,
  rerolls: REROLLS_PER_ROUND,
  carryoverRerolls: 0,
  streak: 0,           // Consecutive 5+ letter words (adds +1 Mult per streak level)
  perks: [],           // Array of perk IDs collected during the run
  pendingPerks: [],    // Offered 3 perk IDs when between rounds (saved for reload safety)
  awaitingPerk: false,
  endlessMode: false,
  dictMode: 'uk',      // 'uk' (British Scrabble CSW24) | 'free'
  dice: [],            // 7 friendly wooden dice (8 with Eighth Die perk)
  rackIds: [],
  playedWords: [],
  lastDefinition: null, // { word, partOfSpeech, definition }
  isRolling: false,
  isScoring: false,
  isChecking: false
};

export const elTray = document.getElementById('tray');
export const elRack = document.getElementById('word-rack');
export const elToast = document.getElementById('toast');

let toastTimer = null;

export function showToast(msg, duration = 2200) {
  elToast.textContent = msg;
  elToast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elToast.classList.remove('show'), duration);
}
