import { clamp } from '../core/numbers.js';
import { smoothstep } from '../core/easing.js';

/** The snow falls over the town: the shadowland pushes it off the screen, and it thins out with the dusk. */
export const createSnow = ({ section, snow }, way) => {
  const shown = { left: 0, light: 1 };
  let width = 0;

  const measure = () => {
    width = section.clientWidth;
  };
  const render = (scroll, at) => {
    const land = way.duskFrom + way.home - scroll;
    const left = Math.round(clamp(land - width, -width, 0));
    const light = Math.round((1 - smoothstep(way.duskFrom, way.duskTo, at)) * 50) / 50;
    if (left !== shown.left) snow.style.transform = `translate3d(${left}px,0,0)`;
    if (light !== shown.light) snow.style.opacity = light;
    shown.left = left;
    shown.light = light;
  };

  return { measure, render };
};
