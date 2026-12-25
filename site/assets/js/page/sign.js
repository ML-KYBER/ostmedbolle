import { hero, query } from '../core/dom.js';
import { reducedMotion } from '../core/config.js';
import { clamp } from '../core/utils.js';

const sign = hero.sign,
  swing = { angle: 0, speed: 0, time: 0, frame: 0 };

let flight = null,
  landing = 0,
  away = false;

const LEAVE = [
  {
    opacity: 1,
    translate: '0 0',
    scale: '1',
    filter: 'blur(0px)',
    easing: 'cubic-bezier(.3,0,.6,1)',
  },
  {
    opacity: 1,
    translate: '0 .4rem',
    scale: '1.03 .95',
    filter: 'blur(0px)',
    offset: 0.22,
    easing: 'cubic-bezier(.5,0,.85,.3)',
  },
  { opacity: 0, translate: '0 -5rem', scale: '.5', filter: 'blur(8px)' },
];

const RETURN = [
  {
    opacity: 0,
    translate: '0 -4rem',
    scale: '.6',
    filter: 'blur(8px)',
    easing: 'cubic-bezier(.45,0,.9,.5)',
  },
  {
    opacity: 1,
    translate: '0 .35rem',
    scale: '1.04 .94',
    filter: 'blur(0px)',
    offset: 0.55,
    easing: 'cubic-bezier(.3,.7,.4,1)',
  },
  { opacity: 1, translate: '0 0', scale: '1', filter: 'blur(0px)' },
];

const swingStep = time => {
  const step = clamp((time - swing.time) / 1000, 0, 1 / 30);
  swing.time = time;
  swing.speed += (-34 * swing.angle - 2.6 * swing.speed) * step;
  swing.angle += swing.speed * step;
  if (Math.abs(swing.angle) < 0.03 && Math.abs(swing.speed) < 0.3) {
    Object.assign(swing, { angle: 0, speed: 0, frame: 0 });
    sign.style.rotate = '';
    return;
  }
  sign.style.rotate = `${swing.angle.toFixed(2)}deg`;
  swing.frame = requestAnimationFrame(swingStep);
};

export const swingSign = push => {
  if (reducedMotion) return;
  swing.speed = clamp(swing.speed + push, -90, 90);
  if (swing.frame) return;
  swing.time = performance.now();
  swing.frame = requestAnimationFrame(swingStep);
};

export const nudgeSign = (x, strength) => {
  const box = sign.getBoundingClientRect();
  swingSign(x < box.left + box.width / 2 ? -strength : strength);
};

export const flySign = leaving => {
  away = leaving;
  flight?.cancel();
  clearTimeout(landing);
  sign.style.visibility = leaving && reducedMotion ? 'hidden' : '';
  if (reducedMotion) return;
  flight = sign.animate(leaving ? LEAVE : RETURN, {
    duration: leaving ? 560 : 760,
    delay: leaving ? 0 : 480,
    fill: leaving ? 'forwards' : 'backwards',
  });
  if (leaving)
    flight.finished
      .then(() => {
        if (away) sign.style.visibility = 'hidden';
      })
      .catch(() => {});
  else landing = setTimeout(() => swingSign(Math.random() < 0.5 ? -24 : 24), 900);
};

export function setupSign() {
  const month = new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Copenhagen',
    month: 'numeric',
  }).format(new Date());
  query('.wrapsk')?.toggleAttribute('hidden', month !== '12');
  sign.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse' && !away) nudgeSign(e.clientX, 10);
  });
  sign.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') nudgeSign(e.clientX, 14);
  });
}
