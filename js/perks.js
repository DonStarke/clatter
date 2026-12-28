// Between-round upgrades (pick 1 of 3 simple perks after clearing a round)

import { makeEighthDie } from './constants.js?v=3.0.0';
import { state } from './state.js?v=3.0.0';

export const PERK_POOL = [
  {
    id: 'extra_wild',
    emoji: '🃏',
    name: 'Wild Engraver',
    desc: 'Upgrade a rare die face into a Wild ? face.',
    maxStacks: 3
  },
  {
    id: 'golden_luck',
    emoji: '⭐',
    name: 'Golden Luck',
    desc: '+1 extra Gold ★ bonus die on every turn.',
    maxStacks: 2
  },
  {
    id: 'long_boost',
    emoji: '🔥',
    name: 'Wordsmith',
    desc: '5+ letter words gain +2 Mult.',
    maxStacks: 3
  },
  {
    id: 'deep_cup',
    emoji: '🔄',
    name: 'Deep Cup',
    desc: '+2 Rerolls at the start of every round.',
    maxStacks: 3
  },
  {
    id: 'extra_turn',
    emoji: '⏳',
    name: 'Extra Turn',
    desc: '+1 Turn every round (5 turns total).',
    maxStacks: 1
  },
  {
    id: 'double_gold',
    emoji: '✨',
    name: 'Midas Touch',
    desc: 'Gold ★ dice give +4 Mult instead of +2.',
    maxStacks: 1
  },
  {
    id: 'heavy_letters',
    emoji: '💎',
    name: 'Heavy Ink',
    desc: 'Every letter scores +3 extra base points.',
    maxStacks: 3
  },
  {
    id: 'master_crafter',
    emoji: '👑',
    name: 'Master Crafter',
    desc: '6+ letter words gain +30 Pts and +2 Mult.',
    maxStacks: 1
  },
  {
    id: 'eighth_die',
    emoji: '🎲',
    name: 'Eighth Die',
    desc: 'Add an 8th friendly die (E, A, S, T, R, ?) to your tray.',
    maxStacks: 1
  }
];

const WILD_UPGRADE_PRIORITY = ['Z', 'QU', 'V', 'K', 'W', 'F', 'B', 'G', 'Y', 'P', 'M', 'H', 'C', 'D'];

export function getPerkDef(id) {
  return PERK_POOL.find(p => p.id === id) || null;
}

export function getPerkCount(id) {
  return state.perks.reduce((acc, pid) => acc + (pid === id ? 1 : 0), 0);
}

export function getPerkModifiers() {
  const extraTurns = getPerkCount('extra_turn');
  const extraRerolls = getPerkCount('deep_cup') * 2;
  const extraGold = getPerkCount('golden_luck');
  const goldMult = getPerkCount('double_gold') > 0 ? 4 : 2;
  const longWordMult = getPerkCount('long_boost') * 2;
  const letterBonus = getPerkCount('heavy_letters') * 3;
  const hasMaster = getPerkCount('master_crafter') > 0;

  return {
    extraTurns,
    extraRerolls,
    extraGold,
    goldMult,
    longWordMult,
    letterBonus,
    sixPlusPts: hasMaster ? 30 : 0,
    sixPlusMult: hasMaster ? 2 : 0
  };
}

export function rollPerkChoices(count = 3) {
  const eligible = PERK_POOL.filter(p => {
    const owned = getPerkCount(p.id);
    if (owned >= p.maxStacks) return false;
    if (p.id === 'eighth_die' && state.dice.length >= 8) return false;
    return true;
  });

  // Shuffle copy
  const pool = eligible.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}

export function applyPerk(perkId) {
  const def = getPerkDef(perkId);
  if (!def) return null;

  state.perks.push(perkId);
  let detail = def.desc;

  if (perkId === 'extra_wild') {
    let replaced = null;
    for (const targetLetter of WILD_UPGRADE_PRIORITY) {
      for (const die of state.dice) {
        const idx = die.faces.indexOf(targetLetter);
        if (idx !== -1) {
          die.faces[idx] = '?';
          replaced = targetLetter;
          break;
        }
      }
      if (replaced) break;
    }
    if (replaced) {
      detail = `Upgraded ${replaced} face → Wild ?!`;
    }
  } else if (perkId === 'eighth_die') {
    if (state.dice.length < 8) {
      state.dice.push(makeEighthDie());
      detail = 'Added 8th friendly die to your tray!';
    }
  }

  return { def, detail };
}
