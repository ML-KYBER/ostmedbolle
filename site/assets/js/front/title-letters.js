import { hero } from '../core/dom.js';
import { reducedMotion } from '../core/config.js';

const titleLetters = (() => {
  const heading = hero.h1;
  const parts = [...heading.childNodes];
  const spans = [];
  heading.setAttribute('aria-label', heading.textContent.replace(/\s+/g, ' ').trim());
  heading.textContent = '';
  for (const part of parts) {
    if (part.nodeName === 'BR') {
      heading.append(' ', part);
      continue;
    }
    part.textContent
      .split(/\s+/)
      .filter(Boolean)
      .forEach((word, wordIndex) => {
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
  }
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
