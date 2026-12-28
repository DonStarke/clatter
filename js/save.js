// LocalStorage persistence for active v3 runs and personal best high scores

import { TURNS_PER_ROUND, REROLLS_PER_ROUND, getRoundConfig, makeTrayDice } from './constants.js?v=3.0.0';
import { state } from './state.js?v=3.0.0';

const SAVE_KEY = 'clatter_save_v3';
const HIGH_KEY = 'clatter_highscores_v3';

export function saveRun() {
  try {
    // Do not persist lost runs
    if (state.turns <= 0 && state.score < state.target) {
      clearSave();
      return;
    }
    const payload = {
      v: 4,
      ts: Date.now(),
      round: state.round,
      target: state.target,
      goldCount: state.goldCount,
      score: state.score,
      runScore: state.runScore,
      bestWord: state.bestWord,
      bestWordScore: state.bestWordScore,
      turns: state.turns,
      rerolls: state.rerolls,
      carryoverRerolls: state.carryoverRerolls,
      streak: state.streak,
      perks: state.perks.slice(),
      pendingPerks: state.pendingPerks.slice(),
      awaitingPerk: !!state.awaitingPerk,
      endlessMode: !!state.endlessMode,
      dictMode: state.dictMode,
      dice: state.dice,
      playedWords: state.playedWords.slice()
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch (_) {}
}

export function loadSaveMeta() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.dice) || data.dice.length < 7) return null;
    if (data.turns <= 0 && data.score < data.target) return null;
    return data;
  } catch (_) {
    return null;
  }
}

export function applySaveData(data) {
  const cfg = getRoundConfig(data.round || 1);
  state.round = cfg.round;
  state.target = typeof data.target === 'number' ? data.target : cfg.target;
  state.goldCount = typeof data.goldCount === 'number' ? data.goldCount : cfg.goldCount;
  state.score = data.score || 0;
  state.runScore = data.runScore || 0;
  state.bestWord = data.bestWord || '';
  state.bestWordScore = data.bestWordScore || 0;
  state.turns = typeof data.turns === 'number' ? data.turns : TURNS_PER_ROUND;
  state.rerolls = typeof data.rerolls === 'number' ? data.rerolls : REROLLS_PER_ROUND;
  state.carryoverRerolls = data.carryoverRerolls || 0;
  state.streak = data.streak || 0;
  state.perks = Array.isArray(data.perks) ? data.perks.slice() : [];
  state.pendingPerks = Array.isArray(data.pendingPerks) ? data.pendingPerks.slice() : [];
  state.awaitingPerk = !!data.awaitingPerk;
  state.endlessMode = !!data.endlessMode || cfg.isEndless;
  state.dictMode = data.dictMode === 'free' ? 'free' : 'uk';
  state.dice = Array.isArray(data.dice) && data.dice.length >= 7
    ? data.dice.map(d => ({
        id: d.id,
        faces: Array.isArray(d.faces) ? d.faces.slice() : ['A', 'E', 'I', 'O', 'U', 'E'],
        topFace: typeof d.topFace === 'number' ? d.topFace : 0,
        marked: !!d.marked,
        inRack: false,
        wildLetter: null
      }))
    : makeTrayDice();
  state.playedWords = Array.isArray(data.playedWords) ? data.playedWords.slice() : [];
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

export function loadHighScores() {
  try {
    const raw = localStorage.getItem(HIGH_KEY);
    if (!raw) return { bestRunScore: 0, bestRound: 0, bestWord: '', bestWordScore: 0 };
    const parsed = JSON.parse(raw);
    return {
      bestRunScore: parsed.bestRunScore || 0,
      bestRound: parsed.bestRound || 0,
      bestWord: parsed.bestWord || '',
      bestWordScore: parsed.bestWordScore || 0
    };
  } catch (_) {
    return { bestRunScore: 0, bestRound: 0, bestWord: '', bestWordScore: 0 };
  }
}

export function recordHighScore({ runScore = 0, roundCleared = 0, bestWord = '', bestWordScore = 0 }) {
  try {
    const cur = loadHighScores();
    const next = {
      bestRunScore: Math.max(cur.bestRunScore, runScore),
      bestRound: Math.max(cur.bestRound, roundCleared),
      bestWord: bestWordScore > cur.bestWordScore ? bestWord : cur.bestWord,
      bestWordScore: Math.max(cur.bestWordScore, bestWordScore)
    };
    localStorage.setItem(HIGH_KEY, JSON.stringify(next));
  } catch (_) {}
}
