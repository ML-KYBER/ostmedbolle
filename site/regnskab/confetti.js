import { createElement } from './elements.js';

const PIECES = 60;
const COLOURS = ['#FFB43F', '#FFF9EE', '#FFE7A0', '#2B1D14', '#F7C548'];

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const throwPiece = (piece, angle, speed) => {
  const x = Math.cos(angle) * speed;
  const y = Math.sin(angle) * speed;
  piece.animate(
    [
      { transform: 'translate(0,0) rotate(0)', opacity: 1 },
      {
        transform: `translate(${x}px,${y - 120}px) rotate(${Math.random() * 600}deg)`,
        opacity: 1,
        offset: 0.45,
      },
      {
        transform: `translate(${x * 1.3}px,${y + 420}px) rotate(${Math.random() * 1000}deg)`,
        opacity: 0,
      },
    ],
    {
      duration: 1900 + Math.random() * 800,
      easing: 'cubic-bezier(.2,.7,.4,1)',
      fill: 'forwards',
    },
  );
};

export const burstConfetti = story => {
  if (reducedMotion.matches) return;
  const box = createElement('div', 'konfetti');
  story.append(box);
  for (let index = 0; index < PIECES; index++) {
    const piece = createElement('i', index % 3 ? null : 'tri');
    piece.style.background = COLOURS[index % COLOURS.length];
    piece.style.left = `${50 + (Math.random() - 0.5) * 20}%`;
    piece.style.top = '42%';
    box.append(piece);
    const angle = Math.random() * Math.PI * 2;
    const speed = 120 + Math.random() * 260;
    throwPiece(piece, angle, speed);
  }
  setTimeout(() => box.remove(), 3000);
};
