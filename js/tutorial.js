// Step-by-step interactive tutorial overlay with Skip button

import { sfx } from './audio.js?v=2.0.0';

const STEPS = [
  {
    emoji: '🎲',
    title: 'Welcome to Clatter!',
    html: 'Beat <strong>8 escalating rounds</strong> using <strong>7 wooden letter dice</strong> with classic Scrabble letter scores (including a <strong>QU</strong> die!). You have <strong>4 turns</strong> per round to hit the score target.'
  },
  {
    emoji: '🔤',
    title: 'Spell Long Words',
    html: 'Tap dice in the tray to add them to your <strong>Word Rack</strong> (drag dice on the felt to arrange them without rerolling).<ul><li>Tap any tile in the rack to remove it <strong>and later letters</strong>.</li><li><strong>Longer words multiply faster</strong> — using all 7 dice earns a huge Full Tray Bonus!</li><li><strong>QU</strong> counts as 2 letters and 10 Scrabble points.</li></ul>'
  },
  {
    emoji: '★',
    title: 'Marked Dice (Rounds 3–8)',
    html: 'After Rounds 1–2, gold-highlighted <strong>★ dice</strong> appear after each roll and <strong>must be included</strong> in your submitted word:<ul><li><strong>Rounds 1–2:</strong> Free long words (no marks).</li><li><strong>Rounds 3–4:</strong> Use <strong>1 marked ★ die</strong>.</li><li><strong>Rounds 5–6:</strong> Use <strong>2 marked ★ dice</strong>.</li><li><strong>Rounds 7–8:</strong> Use <strong>3 marked ★ dice</strong>.</li></ul>'
  },
  {
    emoji: '🔄',
    title: 'Full-Board Rerolls & Dictionary',
    html: 'You get <strong>4 full-board rerolls</strong> every turn:<ul><li>Tap <strong>ROLL ALL</strong> or give your phone a <strong>firm shake</strong> to reroll all 7 dice and get fresh marks.</li><li>Marks are smartly chosen after each roll so every board stays playable.</li><li>Words validate against the <strong>British Scrabble Dictionary</strong> on submit, with definitions shown above the tray.</li></ul>'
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
