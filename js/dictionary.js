// British Scrabble Dictionary (CSW24 via jsDelivr), smart post-roll mark picker, and definition lookup

const CSW24_URL = 'https://cdn.jsdelivr.net/gh/kamilmielnik/scrabble-dictionaries@master/english/csw24.txt';
const DEF_API = 'https://api.dictionaryapi.dev/api/v2/entries/en/';

let wordSet = null;
let shortWords = [];       // Words of length 2..8 (supports 7 dice + QU digraph)
let shortWordMasks = null; // Uint32Array of 26-bit letter presence masks
let loadPromise = null;
let loadFailed = false;

const apiValidityCache = new Map();
const defCache = new Map();

export function isDictionaryReady() {
  return wordSet !== null;
}

export function initDictionary() {
  if (wordSet) return Promise.resolve(wordSet);
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      const res = await fetch(CSW24_URL, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const nextSet = new Set();
      const nextShort = [];
      const maskArr = [];
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const w = lines[i].trim().toUpperCase();
        if (w.length < 2) continue;
        nextSet.add(w);
        if (w.length <= 8) {
          let mask = 0;
          let validAlpha = true;
          for (let j = 0; j < w.length; j++) {
            const code = w.charCodeAt(j) - 65;
            if (code < 0 || code > 25) { validAlpha = false; break; }
            mask |= (1 << code);
          }
          if (validAlpha) {
            nextShort.push(w);
            maskArr.push(mask);
          }
        }
      }
      wordSet = nextSet;
      shortWords = nextShort;
      shortWordMasks = new Uint32Array(maskArr);
      loadFailed = false;
      return wordSet;
    } catch (_) {
      loadFailed = true;
      loadPromise = null;
      return null;
    }
  })();

  return loadPromise;
}

/**
 * Finds all valid unused CSW24 words that can be formed from the given die faces
 * (supporting both single-letter faces and the 'QU' digraph face).
 */
function findPlayableWordsForFaces(faces, excludedWords = []) {
  if (!wordSet || !shortWordMasks || shortWords.length === 0) return null;
  if (!Array.isArray(faces) || faces.length < 2) return [];

  const singleCounts = new Uint8Array(26);
  let quCount = 0;
  let handMask = 0;
  let maxLen = 0;

  for (let i = 0; i < faces.length; i++) {
    const token = String(faces[i] || '').toUpperCase();
    if (token === 'QU') {
      quCount++;
      handMask |= (1 << 16) | (1 << 20); // Q and U
      maxLen += 2;
    } else if (token.length === 1) {
      const code = token.charCodeAt(0) - 65;
      if (code >= 0 && code <= 25) {
        singleCounts[code]++;
        handMask |= (1 << code);
        maxLen += 1;
      }
    }
  }

  const excluded = excludedWords && excludedWords.length
    ? new Set(excludedWords.map(w => w.toUpperCase()))
    : null;
  const wc = new Uint8Array(26);
  const touched = [];
  const found = [];

  for (let i = 0; i < shortWords.length; i++) {
    if ((shortWordMasks[i] & ~handMask) !== 0) continue;
    const w = shortWords[i];
    if (w.length > maxLen) continue;
    if (excluded && excluded.has(w)) continue;

    let usedQu = 0;
    let ok = true;
    touched.length = 0;

    for (let j = 0; j < w.length; j++) {
      const ch = w[j];
      if (ch === 'Q') {
        if (j + 1 >= w.length || w[j + 1] !== 'U') {
          ok = false;
          break;
        }
        usedQu++;
        if (usedQu > quCount) {
          ok = false;
          break;
        }
        j++; // consume the U paired with Q
      } else {
        const c = ch.charCodeAt(0) - 65;
        wc[c]++;
        touched.push(c);
        if (wc[c] > singleCounts[c]) {
          ok = false;
          break;
        }
      }
    }
    for (let k = 0; k < touched.length; k++) wc[touched[k]] = 0;
    if (ok) found.push({ word: w, usedQu });
  }

  return found;
}

function wordUsesRequiredTokens(entry, reqTokens) {
  let reqQu = 0;
  const reqMap = Object.create(null);
  for (let i = 0; i < reqTokens.length; i++) {
    const t = reqTokens[i];
    if (t === 'QU') reqQu++;
    else reqMap[t] = (reqMap[t] || 0) + 1;
  }
  if (entry.usedQu < reqQu) return false;

  const w = entry.word;
  for (const ch in reqMap) {
    let cnt = 0;
    for (let i = 0; i < w.length; i++) {
      if (w[i] === 'Q' && w[i + 1] === 'U') {
        i++;
        continue;
      }
      if (w[i] === ch) cnt++;
    }
    if (cnt < reqMap[ch]) return false;
  }
  return true;
}

function getIndexCombos(n, k) {
  const res = [];
  const cur = [];
  function rec(start) {
    if (cur.length === k) {
      res.push(cur.slice());
      return;
    }
    for (let i = start; i < n; i++) {
      cur.push(i);
      rec(i + 1);
      cur.pop();
    }
  }
  rec(0);
  return res;
}

function pickRandomIndices(n, k) {
  const pool = Array.from({ length: n }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(k, n));
}

/**
 * Smart post-roll mark picker.
 * Given the 7 rolled die faces and how many dice must be marked (0..3),
 * returns { playable: boolean, indices: number[], wordCount: number }.
 *
 * - Picks from combinations guaranteed to have healthy playable word options
 *   (preferring >= 5 words of 4+ letters and >= 10 total words, gracefully stepping down).
 * - If dictionary is unavailable or in free mode, returns random indices and playable: true.
 */
export function pickSmartMarkedIndices(faces, markCount, excludedWords = [], useDict = true) {
  const n = Array.isArray(faces) ? faces.length : 0;
  const k = Math.max(0, Math.min(markCount || 0, n));
  if (n < 2) return { playable: false, indices: [], wordCount: 0 };

  if (!useDict || !wordSet || !shortWordMasks || shortWords.length === 0) {
    return { playable: true, indices: pickRandomIndices(n, k), wordCount: -1 };
  }

  const normalized = faces.map(f => String(f || '').toUpperCase());
  const found = findPlayableWordsForFaces(normalized, excludedWords);
  if (!found || found.length === 0) {
    return { playable: false, indices: [], wordCount: 0 };
  }

  if (k === 0) {
    return { playable: true, indices: [], wordCount: found.length };
  }

  const combos = getIndexCombos(n, k);
  const scored = [];
  for (let i = 0; i < combos.length; i++) {
    const combo = combos[i];
    const req = combo.map(idx => normalized[idx]);
    let total = 0;
    let len4 = 0;
    for (let j = 0; j < found.length; j++) {
      if (wordUsesRequiredTokens(found[j], req)) {
        total++;
        if (found[j].word.length >= 4) len4++;
      }
    }
    if (total > 0) scored.push({ combo, total, len4 });
  }

  if (scored.length === 0) {
    return { playable: false, indices: [], wordCount: 0 };
  }

  // Prefer combinations with rich human-friendly word choices
  let pool = scored.filter(s => s.len4 >= 5 && s.total >= 10);
  if (!pool.length) pool = scored.filter(s => s.len4 >= 2 && s.total >= 5);
  if (!pool.length) pool = scored.filter(s => s.total >= 3);
  if (!pool.length) pool = scored;

  const chosen = pool[Math.floor(Math.random() * pool.length)];
  return { playable: true, indices: chosen.combo, wordCount: chosen.total };
}

/**
 * Checks whether a word is valid in the British Scrabble Dictionary (CSW24).
 * Falls back to dictionaryapi.dev if the CSW24 list cannot be downloaded.
 * Returns { valid: boolean, source: 'csw' | 'api' | 'offline' }.
 */
export async function checkBritishScrabbleWord(rawWord) {
  const word = String(rawWord || '').trim().toUpperCase();
  if (word.length < 2) return { valid: false, source: 'csw' };

  if (!wordSet && !loadFailed) {
    await initDictionary();
  }

  if (wordSet) {
    return { valid: wordSet.has(word), source: 'csw' };
  }

  // Fallback to online dictionary API if CSW list couldn't be fetched
  if (apiValidityCache.has(word)) {
    return { valid: apiValidityCache.get(word), source: 'api' };
  }

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const res = await fetch(`${DEF_API}${word.toLowerCase()}`, { signal: ctrl.signal });
    clearTimeout(timer);
    const ok = res.ok;
    apiValidityCache.set(word, ok);
    if (ok) {
      try {
        const data = await res.json();
        const parsed = parseDefinition(word, data);
        if (parsed) defCache.set(word, parsed);
      } catch (_) {}
    }
    return { valid: ok, source: 'api' };
  } catch (_) {
    return { valid: true, source: 'offline' };
  }
}

function parseDefinition(word, data) {
  if (!Array.isArray(data) || !data.length) return null;
  const entry = data[0];
  const meanings = Array.isArray(entry.meanings) ? entry.meanings : [];
  for (const m of meanings) {
    const defs = Array.isArray(m.definitions) ? m.definitions : [];
    if (defs.length && defs[0].definition) {
      return {
        word,
        partOfSpeech: m.partOfSpeech || '',
        definition: defs[0].definition
      };
    }
  }
  return null;
}

/**
 * Fetches a concise English definition for a submitted word.
 * Always resolves (never throws); returns null if unavailable.
 */
export async function fetchWordDefinition(rawWord) {
  const word = String(rawWord || '').trim().toUpperCase();
  if (!word) return null;
  if (defCache.has(word)) return defCache.get(word);

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const res = await fetch(`${DEF_API}${word.toLowerCase()}`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) {
      defCache.set(word, null);
      return null;
    }
    const data = await res.json();
    const parsed = parseDefinition(word, data);
    defCache.set(word, parsed);
    return parsed;
  } catch (_) {
    return null;
  }
}
