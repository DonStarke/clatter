// British Scrabble Dictionary (CSW24 via jsDelivr) + Definition lookup (dictionaryapi.dev)

const CSW24_URL = 'https://cdn.jsdelivr.net/gh/kamilmielnik/scrabble-dictionaries@master/english/csw24.txt';
const DEF_API = 'https://api.dictionaryapi.dev/api/v2/entries/en/';

let wordSet = null;
let shortWords = [];       // Words of length 2..7 (fast playable-word check)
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
        if (w.length <= 7) {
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
 * Checks whether at least one valid unused British Scrabble word (length >= 2)
 * can be formed from the given array of uppercase letters.
 * Returns true if the dictionary is not yet loaded so the game never stalls or loops.
 */
export function hasPlayableWord(letters, excludedWords = []) {
  if (!wordSet || !shortWordMasks || shortWords.length === 0) return true;
  if (!Array.isArray(letters) || letters.length < 2) return false;

  const handCounts = new Uint8Array(26);
  let handMask = 0;
  for (let i = 0; i < letters.length; i++) {
    const ch = String(letters[i] || '').toUpperCase();
    const code = ch.charCodeAt(0) - 65;
    if (code >= 0 && code <= 25) {
      handCounts[code]++;
      handMask |= (1 << code);
    }
  }

  const excluded = excludedWords && excludedWords.length ? new Set(excludedWords.map(w => w.toUpperCase())) : null;
  const maxLen = letters.length;
  const wordCounts = new Uint8Array(26);

  for (let i = 0; i < shortWords.length; i++) {
    // Bitmask pre-filter skips ~99.8% of non-matching words in a single bitwise op
    if ((shortWordMasks[i] & ~handMask) !== 0) continue;
    const w = shortWords[i];
    if (w.length > maxLen) continue;
    if (excluded && excluded.has(w)) continue;

    let ok = true;
    for (let j = 0; j < w.length; j++) {
      const c = w.charCodeAt(j) - 65;
      wordCounts[c]++;
      if (wordCounts[c] > handCounts[c]) {
        ok = false;
        // Clear only touched entries
        for (let k = 0; k <= j; k++) wordCounts[w.charCodeAt(k) - 65] = 0;
        break;
      }
    }
    if (ok) {
      for (let j = 0; j < w.length; j++) wordCounts[w.charCodeAt(j) - 65] = 0;
      return true;
    }
  }
  return false;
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
      // Cache definition opportunistically from the same response
      try {
        const data = await res.json();
        const parsed = parseDefinition(word, data);
        if (parsed) defCache.set(word, parsed);
      } catch (_) {}
    }
    return { valid: ok, source: 'api' };
  } catch (_) {
    // Graceful offline fallback so the game never stalls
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
