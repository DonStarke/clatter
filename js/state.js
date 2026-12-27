// Shared game state, DOM element references, and small utilities

import { TURNS_PER_ROUND, REROLLS_PER_TURN } from './constants.js?v=2.0.0';

export const state = {
  round: 1,
  target: 180,
  requiredMarks: 0,
  score: 0,
  turns: TURNS_PER_ROUND,
  rerolls: REROLLS_PER_TURN,
  dictMode: 'uk', // 'uk' (British Scrabble CSW24) | 'free'
  dice: [],       // Fixed 7 wooden dice on the tray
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

export function showToast(msg, duration = 2000) {
  elToast.textContent = msg;
  elToast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elToast.classList.remove('show'), duration);
}
