// Step-by-step interactive tutorial overlay with Skip button

import { sfx } from './audio.js?v=1.3.1';

const STEPS = [
  {
    emoji: '🎲',
    title: 'Welcome to Clatter!',
    html: 'Roll <strong>7 wooden letter dice</strong> each turn and spell words to beat the encounter score target before your <strong>4 turns</strong> run out.'
  },
  {
    emoji: '🔤',
    title: 'Build a Word',
    html: 'Tap dice in the tray to place them in your <strong>Word Rack</strong>.<ul><li>Tap a tile in the rack again to remove it.</li><li>Use <strong>◀ ▶</strong> to reorder letters for better combos.</li><li>Longer words multiply your score faster!</li></ul>'
  },
  {
    emoji: '✨',
    title: 'Materials & Scoring',
    html: 'Score = <strong>Points × Mult</strong>, evaluated left-to-right:<ul><li><strong>Wood:</strong> Classic die, letter points only.</li><li><strong>Ivory:</strong> +15 Points.</li><li><strong>Brass:</strong> +4 Mult.</li><li><strong>Glass:</strong> ×2 Mult (1-in-6 chance to shatter!).</li><li><strong>Magnet:</strong> +10 Points per adjacent die.</li></ul>'
  },
  {
    emoji: '🔒',
    title: 'Reroll, Shake & Tools',
    html: 'You get <strong>2 rerolls</strong> per turn and <strong>1 Set token</strong> per encounter:<ul><li>Tap <strong>ROLL</strong> or give your phone a <strong>firm shake</strong> to reroll unlocked dice.</li><li><strong>LOCK:</strong> Protect dice from rerolls or flushes.</li><li><strong>SET:</strong> Turn a die to any of its 6 faces.</li><li><strong>FLUSH:</strong> Discard unlocked dice &amp; redraw (−1 turn).</li></ul>'
  },
  {
    emoji: '🏆',
    title: 'Ready to Roll?',
    html: 'Use <strong>DICT</strong> at the top to switch between <strong>FREE</strong> mode (any 2+ letters) and <strong>ONLINE</strong> dictionary checks. Hit <strong>Start Playing</strong> to toss your first hand!'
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
