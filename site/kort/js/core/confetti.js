import { reducedMotion } from './page.js';
import { make } from '../../../assets/js/core/elements.js';

const COLORS = ['#FFB43F', '#FF632C', '#FFE7A0', '#F7C548', '#2B1D14', '#D9944F'];

export const launchConfetti = origin => {
  if (reducedMotion.matches) return;
  const box = origin.getBoundingClientRect();
  const container = make('div', 'konfetti');
  document.body.append(container);
  for (let i = 0; i < 48; i++) {
    const piece = make('i', i % 3 ? null : 'tri');
    piece.style.background = COLORS[i % COLORS.length];
    piece.style.left = `${box.left + box.width / 2}px`;
    piece.style.top = `${box.top + box.height / 2}px`;
    container.append(piece);
    const angle = Math.random() * Math.PI * 2;
    const speed = 110 + Math.random() * 230;
    piece.animate(
      [
        { transform: 'translate(0,0) rotate(0)', opacity: 1 },
        {
          transform: `translate(${Math.cos(angle) * speed}px,${Math.sin(angle) * speed - 90}px) rotate(${Math.random() * 540}deg)`,
          opacity: 1,
          offset: 0.5,
        },
        {
          transform: `translate(${Math.cos(angle) * speed * 1.25}px,${Math.sin(angle) * speed + 280}px) rotate(${Math.random() * 900}deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 1500 + Math.random() * 700,
        easing: 'cubic-bezier(.2,.7,.4,1)',
        fill: 'forwards',
      },
    );
  }
  setTimeout(() => container.remove(), 2400);
};
