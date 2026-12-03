import { hero } from './dom.js';
import { reducedMotion } from './config.js';
import { state } from './state.js';

const titleLetters = (() => {
  const heading = hero.h1,
    text = heading.textContent.trim(),
    spans = [];
  heading.setAttribute('aria-label', text);
  heading.textContent = '';
  text.split(' ').forEach((word, wordIndex) => {
    if (wordIndex) heading.append(' ');
    const wordSpan = document.createElement('span');
    wordSpan.className = 'w';
    wordSpan.setAttribute('aria-hidden', 'true');
    for (const character of word) {
      const charSpan = document.createElement('span');
      charSpan.className = 'ch';
      charSpan.textContent = character;
      wordSpan.append(charSpan);
      spans.push(charSpan);
    }
    heading.append(wordSpan);
  });
  return spans;
})();

const hopLetter = (letter, amount, delay) =>
  setTimeout(() => {
    if (letter.classList.contains('hop') && amount < 1) return;
    letter.style.setProperty('--a', amount.toFixed(2));
    letter.style.setProperty('--r', `${(Math.random() * 18 - 9).toFixed(1)}deg`);
    letter.classList.remove('hop');
    void letter.offsetWidth;
    letter.classList.add('hop');
  }, delay);

let titleAnimations = [];

export const flyTitle = leaving => {
  titleAnimations.forEach(animation => animation.cancel());
  titleAnimations = [];
  hero.h1.style.visibility = leaving && reducedMotion ? 'hidden' : '';
  if (reducedMotion) return;
  const fontSize = parseFloat(getComputedStyle(hero.h1).fontSize),
    middle = (titleLetters.length - 1) / 2;
  titleAnimations = titleLetters.map((letter, i) => {
    const tilt = Math.random() * 30 - 15,
      distance = Math.abs(i - middle);
    return letter.animate(
      leaving
        ? [
            {
              transform: 'none',
              opacity: 1,
              filter: 'blur(0px)',
              easing: 'cubic-bezier(.3,0,.6,1)',
            },
            {
              transform: `translateY(${fontSize * 0.05}px) scale(1.06,.9)`,
              opacity: 1,
              filter: 'blur(0px)',
              offset: 0.22,
              easing: 'cubic-bezier(.5,0,.85,.3)',
            },
            {
              transform: `translateY(${-fontSize * 0.9}px) rotate(${tilt}deg) scale(.8)`,
              opacity: 0,
              filter: 'blur(8px)',
            },
          ]
        : [
            {
              transform: `translateY(${-fontSize * 0.7}px) rotate(${tilt}deg) scale(.85)`,
              opacity: 0,
              filter: 'blur(8px)',
              easing: 'cubic-bezier(.4,0,.9,.6)',
            },
            {
              transform: 'translateY(0px) scale(1.12,.86)',
              opacity: 1,
              filter: 'blur(0px)',
              offset: 0.5,
              easing: 'cubic-bezier(.3,.7,.4,1)',
            },
            {
              transform: `translateY(${-fontSize * 0.05}px) scale(.97,1.03)`,
              opacity: 1,
              filter: 'blur(0px)',
              offset: 0.75,
            },
            { transform: 'none', opacity: 1, filter: 'blur(0px)' },
          ],
      {
        duration: leaving ? 560 : 820,
        delay: leaving ? distance * 24 : 480 + distance * 40,
        fill: leaving ? 'forwards' : 'backwards',
      },
    );
  });
  if (leaving)
    Promise.all(titleAnimations.map(animation => animation.finished))
      .then(() => {
        if (state.inlinePanel) hero.h1.style.visibility = 'hidden';
      })
      .catch(() => {});
};

export function setupTitleLetters() {
  titleLetters.forEach((letter, i) => {
    letter.addEventListener('animationend', () => letter.classList.remove('hop'));
    letter.addEventListener('pointerenter', e => {
      if (reducedMotion || e.pointerType !== 'mouse' || letter.classList.contains('hop')) return;
      hopLetter(letter, 1, 0);
      if (titleLetters[i - 1]) hopLetter(titleLetters[i - 1], 0.45, 70);
      if (titleLetters[i + 1]) hopLetter(titleLetters[i + 1], 0.45, 70);
    });
    letter.addEventListener('pointerdown', e => {
      if (reducedMotion || e.pointerType === 'mouse') return;
      titleLetters.forEach((other, j) =>
        hopLetter(other, Math.max(0.35, 1 - Math.abs(j - i) * 0.07), Math.abs(j - i) * 45),
      );
    });
  });
}
