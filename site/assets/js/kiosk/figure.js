import { query } from '../front/dom.js';
import { makeSvg } from '../core/elements.js';
import { HATS, SEA_HATS, hatById, wornHat } from './hats.js';
import { bodyPart, hatToWear } from './pictures.js';

export const dressStreet = () => {
  const body = query('.bollenaut .krop');
  if (!body) return;
  body.querySelector('.hat')?.remove();
  const id = wornHat();
  if (id && hatById(id)) body.append(hatToWear(id));
};

export function createFigure(holder) {
  const figure = makeSvg('svg', { viewBox: '0 -70 140 232', class: 'kiosk-bolle' });
  const hats = new Map([...HATS, ...SEA_HATS].map(({ id }) => [id, hatToWear(id)]));
  figure.append(
    bodyPart('ben', '37.8', '109.5', '34', '50'),
    bodyPart('ben', '68.6', '109.5', '34', '50'),
    bodyPart('bollenaut', '0', '0', '140', '150'),
    ...hats.values(),
  );
  holder.append(figure);

  return {
    tryOn(picked) {
      for (const [id, hat] of hats) hat.style.visibility = id === picked ? '' : 'hidden';
    },
    land() {
      figure.classList.remove('lander');
      void figure.getBoundingClientRect();
      figure.classList.add('lander');
    },
  };
}
