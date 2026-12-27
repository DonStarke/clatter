// Shared game state, DOM element references, and small utilities

export const state = {
  encounter: 1,
  target: 250,
  score: 0,
  turns: 4,
  rerolls: 2,
  setTokens: 1,
  mode: 'spell', // 'spell' | 'lock' | 'set'
  dictMode: 'free', // 'free' | 'online'
  pouch: [],
  discard: [],
  hand: [],
  rackIds: [],
  selectedRackId: null,
  playedWords: [],
  isRolling: false,
  isScoring: false,
  wordValid: false,
  wordStatus: 'idle',
  setTargetId: null
};

export const dictCache = new Map();

export const elTray = document.getElementById('tray');
export const elRack = document.getElementById('word-rack');
export const elToast = document.getElementById('toast');
export const elModeBanner = document.getElementById('mode-banner');

let toastTimer = null;

export function showToast(msg) {
  elToast.textContent = msg;
  elToast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elToast.classList.remove('show'), 1800);
}

export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
