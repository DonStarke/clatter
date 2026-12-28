// Step-by-step interactive tutorial overlay with Skip button

import { sfx } from './audio.js?v=3.0.0';

const STEPS = [
  {
    emoji: '🎲',
    title: 'Welcome to Clatter!',
    html: 'Beat <strong>5 escalating rounds</strong> by spelling big words with <strong>7 friendly wooden dice</strong> — then push into <strong>Endless Mode</strong> for high scores!<ul><li>You get <strong>4 turns</strong> and a shared pool of <strong>6 rerolls</strong> per round.</li><li>Spare turns carry over up to <strong>+2 bonus rerolls</strong> into the next round!</li></ul>'
  },
  {
    emoji: '🔒',
    title: 'Lock & Chase Long Words',
    html: 'Tap dice in the tray to <strong>LOCK</strong> them into your Word Rack, then tap <strong>ROLL</strong> to reroll only the rest!<ul><li>Tap any tile in your rack to unlock just that die.</li><li><strong>5+ letter words</strong> build a <strong>🔥 Hot Streak</strong> (+1× Mult per streak!).</li><li><strong>6+ letter words</strong> refund <strong>+1 Reroll</strong> — and 7+ dice trigger a huge <strong>✦ Full Tray Bonus</strong>!</li></ul>'
  },
  {
    emoji: '★',
    title: 'Gold ★ Bonus & Wild ? Dice',
    html: 'Two special boosts help you craft huge words:<ul><li><strong>Gold ★ Dice</strong> are an optional <strong>+2× Mult BONUS</strong> whenever you weave them into your word (never mandatory!).</li><li><strong>Purple Wild ?</strong> faces let you pick <strong>any letter A–Z</strong> to complete a monster word!</li></ul>'
  },
  {
    emoji: '⚡',
    title: 'Pick Upgrades Between Rounds',
    html: 'After clearing each round, choose <strong>1 of 3 powerful upgrades</strong> — extra Wild ? faces, more Gold ★ dice, an 8th die, extra rerolls, or long-word multipliers.<ul><li>Words check against the <strong>British Scrabble Dictionary</strong> on submit (or toggle <strong>DICT: FREE</strong> anytime).</li></ul>'
  }
];

let currentStep = 0;
let onFinishCallback = null;

function renderStep() {
  const s = STEPS[currentStep];
  document.getElementById('tut-step-lbl').textContent = `HOW TO PLAY • ${currentStep + 1} / ${STEPS.length}`;
  document.getElementById('tut-emoji').textContent = s.emoji;
  document.getElementById('tut-title').textContent = s.title;
  document.getElementById('tut-body').innerHTML = s.html;

  const dots = document.getElementById('tut-dots');
  dots.innerHTML = '';
  STEPS.forEach((_, idx) => {
    const d = document.createElement('span');
    d.className = `tut-dot${idx === currentStep ? ' active' : ''}`;
    dots.appendChild(d);
  });

  const btnBack = document.getElementById('tut-back');
  const nav = btnBack.parentElement;
  if (currentStep === 0) {
    btnBack.style.display = 'none';
    nav.style.gridTemplateColumns = '1fr';
  } else {
    btnBack.style.display = 'block';
    nav.style.gridTemplateColumns = '1fr 2fr';
  }
  btnBack.disabled = currentStep === 0;

  const btnNext = document.getElementById('tut-next');
  btnNext.textContent = currentStep === STEPS.length - 1 ? 'START PLAYING 🎲' : 'NEXT →';
}

export function isTutorialOpen() {
  return document.getElementById('tut-backdrop').classList.contains('open');
}

export function openTutorial(onFinish) {
  currentStep = 0;
  onFinishCallback = onFinish || null;
  renderStep();
  document.getElementById('tut-backdrop').classList.add('open');
}

function closeTutorial() {
  document.getElementById('tut-backdrop').classList.remove('open');
  const cb = onFinishCallback;
  onFinishCallback = null;
  if (cb) cb();
}

export function bindTutorialEvents() {
  document.getElementById('tut-skip').addEventListener('click', () => {
    sfx.playClick();
    closeTutorial();
  });
  document.getElementById('tut-back').addEventListener('click', () => {
    if (currentStep > 0) {
      sfx.playClick();
      currentStep--;
      renderStep();
    }
  });
  document.getElementById('tut-next').addEventListener('click', () => {
    sfx.playClick();
    if (currentStep < STEPS.length - 1) {
      currentStep++;
      renderStep();
    } else {
      closeTutorial();
    }
  });
}
