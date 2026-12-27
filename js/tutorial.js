// Step-by-step interactive tutorial overlay with Skip button

import { sfx } from './audio.js?v=1.5.1';

const STEPS = [
  {
    emoji: '🎲',
    title: 'Welcome to Clatter!',
    html: 'Roll <strong>7 wooden letter dice</strong> each turn and spell words to beat the encounter score target before your <strong>4 turns</strong> run out.'
  },
  {
    emoji: '🔤',
    title: 'Build & Arrange a Word',
    html: 'Tap dice in the tray to place them in your <strong>Word Rack</strong> (selected dice ghost out in the tray).<ul><li><strong>Drag dice</strong> around the tray to view them better without re-rolling — a pop-up shows what that die type does!</li><li>Tap a tile in the rack to immediately remove it <strong>and any later letters</strong>.</li><li>Longer words multiply your score faster!</li></ul>'
  },
  {
    emoji: '✨',
    title: 'Materials & Scoring',
    html: 'Score = <strong>Points × Mult</strong>, evaluated left-to-right:<ul><li><strong>Wood:</strong> Classic die, letter points only.</li><li><strong>Ivory:</strong> +15 Points.</li><li><strong>Brass:</strong> +4 Mult.</li><li><strong>Glass:</strong> ×2 Mult (1-in-6 chance to shatter permanently!).</li></ul>'
  },
  {
    emoji: '🔒',
    title: 'Reroll & Lock',
    html: 'You get <strong>2 rerolls</strong> per turn:<ul><li>Tap <strong>ROLL</strong> or give your phone a <strong>firm shake</strong> to reroll unlocked dice.</li><li><strong>LOCK:</strong> Protect dice for a single reroll — locks automatically clear once rolling finishes.</li><li>Tap your <strong>Bag</strong> at the top to see which dice remain for future draws.</li></ul>'
  },
  {
    emoji: '📖',
    title: 'British Scrabble Dictionary',
    html: 'Words are checked against the <strong>British Scrabble Dictionary</strong> only when you hit <strong>Submit</strong>. After each valid word, its definition stays visible above the tray and on the round-end screen!'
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
