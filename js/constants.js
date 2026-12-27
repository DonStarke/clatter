// Constants, version, material metadata, 3D face rotations, and starter pouch

export const APP_VERSION = 'v1.5.0';

export const LETTER_PTS = {
  A:1, E:1, I:1, O:1, U:1, L:1, N:1, R:1, S:1, T:1,
  D:2, G:2,
  B:3, C:3, M:3, P:3,
  F:4, H:4, V:4, W:4, Y:4,
  K:5,
  J:8, X:8,
  Q:10, Z:10
};

export const LEN_TABLE = {
  2: { pts: 5,  mult: 1 },
  3: { pts: 10, mult: 1 },
  4: { pts: 20, mult: 2 },
  5: { pts: 35, mult: 3 },
  6: { pts: 55, mult: 4 },
  7: { pts: 80, mult: 6 }
};

export const MAT_META = {
  wood:  {
    label: 'Wood',
    icon: '🪵',
    tag: '',
    css: 'mat-wood',
    desc: 'Classic die — scores its letter points only.'
  },
  ivory: {
    label: 'Ivory',
    icon: '🦷',
    tag: '+15P',
    css: 'mat-ivory',
    desc: 'Adds +15 Points when used in a word.'
  },
  brass: {
    label: 'Brass',
    icon: '🪙',
    tag: '+4M',
    css: 'mat-brass',
    desc: 'Adds +4 Mult when used in a word.'
  },
  glass: {
    label: 'Glass',
    icon: '💎',
    tag: '×2M',
    css: 'mat-glass',
    desc: 'Doubles Mult (×2) when used. 1-in-6 chance to shatter permanently!'
  }
};

// Exact CSS 3D rotation to bring each face index (0..5) to the viewer (+Z)
export const FACE_ROT = [
  { rx: 0,   ry: 0   }, // 0: Front
  { rx: 0,   ry: 180 }, // 1: Back
  { rx: 0,   ry: -90 }, // 2: Right
  { rx: 0,   ry: 90  }, // 3: Left
  { rx: -90, ry: 0   }, // 4: Top
  { rx: 90,  ry: 0   }  // 5: Bottom
];

export function makeStarterPouch() {
  const defs = [
    // 3 Vowel Dice
    { id: 'd1',  name: 'Vowel I',    material: 'wood',  faces: ['A','E','I','O','U','E'] },
    { id: 'd2',  name: 'Vowel II',   material: 'ivory', faces: ['A','E','I','O','A','Y'] },
    { id: 'd3',  name: 'Vowel III',  material: 'wood',  faces: ['E','I','O','U','A','S'] },
    // 9 Balanced Dice
    { id: 'd4',  name: 'Brass Core', material: 'brass', faces: ['S','T','R','N','L','E'] },
    { id: 'd5',  name: 'Glass Edge', material: 'glass', faces: ['R','T','N','D','A','S'] },
    { id: 'd6',  name: 'Common IV',  material: 'wood',  faces: ['C','M','P','B','O','R'] },
    { id: 'd7',  name: 'Common I',   material: 'wood',  faces: ['T','N','S','R','H','L'] },
    { id: 'd8',  name: 'Common II',  material: 'wood',  faces: ['D','L','C','M','P','A'] },
    { id: 'd9',  name: 'Common III', material: 'wood',  faces: ['G','B','F','W','Y','I'] },
    { id: 'd10', name: 'Sharp I',    material: 'wood',  faces: ['K','V','H','P','C','E'] },
    { id: 'd11', name: 'Sharp II',   material: 'wood',  faces: ['J','X','F','W','G','O'] },
    { id: 'd12', name: 'Rare Edge',  material: 'wood',  faces: ['Z','Q','K','V','U','E'] }
  ];
  return defs.map(d => ({
    ...d,
    topFace: Math.floor(Math.random() * 6),
    locked: false,
    inRack: false,
    shattered: false
  }));
}
