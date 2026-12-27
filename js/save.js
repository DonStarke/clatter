// LocalStorage persistence for continuing an in-progress 8-round run

import { TOTAL_ROUNDS, TURNS_PER_ROUND, REROLLS_PER_TURN, getRoundConfig, makeTrayDice } from './constants.js?v=2.0.0';
import { state } from './state.js?v=2.0.0';

const SAVE_KEY = 'clatter_save_v2';

export function saveRun() {
  try {
    // Do not persist lost runs or completed Round 8 runs
    if (state.turns <= 0 && state.score < state.target) {
      clearSave();
      return;
    }
    if (state.round >= TOTAL_ROUNDS && state.score >= state.target) {
      clearSave();
      return;
    }
    const payload = {
      v: 3,
      ts: Date.now(),
      round: state.round,
      target: state.target,
      requiredMarks: state.requiredMarks,
      score: state.score,
      turns: state.turns,
      rerolls: state.rerolls,
      dictMode: state.dictMode,
      dice: state.dice,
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
    if (!data || !Array.isArray(data.dice) || data.dice.length !== 7) return null;
    if (data.turns <= 0 && data.score < data.target) return null;
    if (data.round >= TOTAL_ROUNDS && data.score >= data.target) return null;
    return data;
  } catch (_) {
    return null;
  }
}

export function applySaveData(data) {
  const cfg = getRoundConfig(data.round || 1);
  state.round = cfg.round;
  state.target = typeof data.target === 'number' ? data.target : cfg.target;
  state.requiredMarks = typeof data.requiredMarks === 'number' ? data.requiredMarks : cfg.marked;
  state.score = data.score || 0;
  state.turns = typeof data.turns === 'number' ? data.turns : TURNS_PER_ROUND;
  state.rerolls = typeof data.rerolls === 'number' ? data.rerolls : REROLLS_PER_TURN;
  state.dictMode = data.dictMode === 'free' ? 'free' : 'uk';
  state.dice = Array.isArray(data.dice) && data.dice.length === 7
    ? data.dice.map(d => ({
        id: d.id,
        faces: Array.isArray(d.faces) ? d.faces.slice() : ['A', 'E', 'I', 'O', 'U', 'E'],
        topFace: typeof d.topFace === 'number' ? d.topFace : 0,
        marked: !!d.marked,
        inRack: false
      }))
    : makeTrayDice();
  state.playedWords = Array.isArray(data.playedWords) ? data.playedWords : [];
  state.rackIds = [];
  state.isRolling = false;
  state.isScoring = false;
  state.isChecking = false;
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch (_) {}
}
