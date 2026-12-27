// LocalStorage persistence for continuing an in-progress run

import { state } from './state.js?v=1.3.0';

const SAVE_KEY = 'clatter_save_v1';

export function saveRun() {
  try {
    // Only persist active (non-lost) runs
    if (state.turns <= 0 && state.score < state.target) {
      clearSave();
      return;
    }
    const payload = {
      v: 1,
      ts: Date.now(),
      encounter: state.encounter,
      target: state.target,
      score: state.score,
      turns: state.turns,
      rerolls: state.rerolls,
      setTokens: state.setTokens,
      dictMode: state.dictMode,
      pouch: state.pouch,
      discard: state.discard,
      hand: state.hand,
      playedWords: state.playedWords
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch (_) {}
}

export function loadSaveMeta() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.hand) || !Array.isArray(data.pouch)) return null;
    if (data.turns <= 0 && data.score < data.target) return null;
    return data;
  } catch (_) {
    return null;
  }
}

export function applySaveData(data) {
  state.encounter = data.encounter || 1;
  state.target = data.target || 250;
  state.score = data.score || 0;
  state.turns = typeof data.turns === 'number' ? data.turns : 4;
  state.rerolls = typeof data.rerolls === 'number' ? data.rerolls : 2;
  state.setTokens = typeof data.setTokens === 'number' ? data.setTokens : 1;
  state.dictMode = data.dictMode === 'online' ? 'online' : 'free';
  state.pouch = Array.isArray(data.pouch) ? data.pouch : [];
  state.discard = Array.isArray(data.discard) ? data.discard : [];
  state.hand = Array.isArray(data.hand) ? data.hand.map(d => ({ ...d, inRack: false })) : [];
  state.playedWords = Array.isArray(data.playedWords) ? data.playedWords : [];
  state.rackIds = [];
  state.selectedRackId = null;
  state.mode = 'spell';
  state.isRolling = false;
  state.isScoring = false;
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch (_) {}
}
