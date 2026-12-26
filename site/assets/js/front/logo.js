import { clamp } from '../core/numbers.js';
import { pickRandom, randomBetween } from '../core/random.js';
import { hero, logo, query } from '../core/dom.js';
import { BREAD_COLORS, BUN_ASPECT, reducedMotion } from '../core/config.js';
import { sound } from '../core/sound.js';
import { startDisco, warmDisco } from '../disco/disco.js';
import { state } from '../core/state.js';
import { closePrivacy } from '../privacy/privacy.js';
import { nudgeSign, swingSign } from './sign.js';

let tapCount = 0;
let lastTapTime = 0;

const spin = { a: 0, t0: 0, raf: 0 };

const spinStep = time => {
  const progress = Math.min(Math.max((time - spin.t0) / 3400, 0), 1);
  const eased = progress < 0.25 ? (progress * progress) / 0.25 : 1 - (1 - progress) ** 2 / 0.75;
  hero.ring.style.setProperty('--spin', `${((spin.a + 120 * eased) % 360).toFixed(2)}deg`);
  if (progress < 1) spin.raf = requestAnimationFrame(spinStep);
  else {
    spin.a = (spin.a + 120) % 360;
    spin.raf = 0;
  }
};

const spillLogoCrumbs = (startX, startY, count, spread) => {
  for (let i = 0; i < count; i++) {
    const crumb = document.createElement('i');
    crumb.className = 'crumb';
    crumb.style.background = pickRandom(BREAD_COLORS);
    crumb.style.left = `${startX}px`;
    crumb.style.top = `${startY}px`;
    logo.append(crumb);
    const angle = randomBetween(-Math.PI * 0.95, -Math.PI * 0.05);
    const velocity = randomBetween(50, 120) * spread;
    const dx = Math.cos(angle) * velocity;
    const dy = Math.sin(angle) * velocity;
    crumb.animate(
      [
        { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
        {
          transform: `translate(${dx}px,${dy}px) rotate(${randomBetween(-360, 360)}deg)`,
          opacity: 1,
          offset: 0.45,
        },
        {
          transform: `translate(${dx * 1.4}px,${dy + 140}px) rotate(${randomBetween(-720, 720)}deg)`,
          opacity: 0,
        },
      ],
      { duration: randomBetween(700, 1000), easing: 'cubic-bezier(.2,.6,.4,1)' },
    ).onfinish = () => crumb.remove();
  }
};

export const squishLogo = () => {
  logo.classList.remove('squish');
  void logo.offsetWidth;
  logo.classList.add('squish');
};

const boomLayer = query('.boom');

function explodeLogo(power) {
  const logoRect = logo.getBoundingClientRect();
  const centerX = logoRect.left + logoRect.width / 2;
  const centerY = logoRect.top + logoRect.height / 2;
  const count = Math.round(6 + 34 * power);
  const gravity = 1600;
  const duration = 1.6;
  const steps = 16;
  for (let i = 0; i < count; i++) {
    const img = document.createElement('img');
    const w = randomBetween(40, 90);
    img.src = `assets/bun-${1 + ((Math.random() * 6) | 0)}.svg`;
    img.alt = '';
    img.style.cssText = `left:${centerX}px;top:${centerY}px;width:${w}px;margin:${(-w * BUN_ASPECT) / 2}px 0 0 ${-w / 2}px`;
    boomLayer.append(img);
    const angle = randomBetween(-Math.PI, 0) + randomBetween(-0.4, 0.4);
    const speed = randomBetween(400, 700 + 600 * power);
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed - 150;
    const spinSpeed = randomBetween(-720, 720);
    const flip = Math.random() < 0.5 ? -1 : 1;
    const frames = [];
    for (let step = 0; step <= steps; step++) {
      const t = (duration * step) / steps;
      frames.push({
        transform: `translate(${vx * t}px,${vy * t + 0.5 * gravity * t * t}px) rotate(${spinSpeed * t}deg) scale(${flip * (0.4 + Math.min(1, step / 3) * 0.6)},${0.4 + Math.min(1, step / 3) * 0.6})`,
      });
    }
    img.animate(frames, { duration: duration * 1000, easing: 'linear' }).onfinish = () =>
      img.remove();
  }
  spillLogoCrumbs(logoRect.width / 2, logoRect.height / 2, 30, 2);
  squishLogo();
  swingSign((Math.random() < 0.5 ? -1 : 1) * (24 + 40 * power));
  sound.boom(power);
}

const charge = { on: false, t0: 0, c: 0, raf: 0, stop: null, skipClick: false, id: null };

const chargeTick = t => {
  const heldMs = t - charge.t0;
  if (heldMs > 220) {
    if (!charge.on) {
      charge.on = true;
      logo.classList.add('charging');
      charge.stop = sound.charge();
    }
    charge.c = clamp((heldMs - 220) / 1300, 0, 1);
    const jitter = charge.c * 6;
    logo.style.setProperty('--s', String(1 + charge.c * 0.25));
    logo.style.setProperty('--c', String(charge.c));
    logo.style.setProperty('--tx', `${randomBetween(-jitter, jitter)}px`);
    logo.style.setProperty('--ty', `${randomBetween(-jitter, jitter)}px`);
  }
  charge.raf = requestAnimationFrame(chargeTick);
};

const chargeEnd = fire => {
  if (charge.id === null) return;
  cancelAnimationFrame(charge.raf);
  charge.id = null;
  if (charge.stop) {
    charge.stop();
    charge.stop = null;
  }
  for (const prop of ['--s', '--c', '--tx', '--ty']) logo.style.removeProperty(prop);
  logo.classList.remove('charging');
  if (charge.on) {
    charge.skipClick = true;
    if (fire) explodeLogo(charge.c);
  }
  charge.on = false;
  charge.c = 0;
};

export function setupLogo() {
  logo.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || reducedMotion) return;
    const rect = logo.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    logo.style.setProperty('--ry', `${x * 22}deg`);
    logo.style.setProperty('--rx', `${-y * 22}deg`);
  });
  logo.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse' && !reducedMotion && !spin.raf) {
      spin.t0 = performance.now();
      spin.raf = requestAnimationFrame(spinStep);
    }
  });
  logo.addEventListener('pointerleave', () => {
    logo.style.removeProperty('--rx');
    logo.style.removeProperty('--ry');
  });
  logo.addEventListener('pointerdown', e => {
    if (reducedMotion || charge.id !== null) return;
    charge.id = e.pointerId;
    charge.t0 = performance.now();
    charge.skipClick = false;
    try {
      logo.setPointerCapture(e.pointerId);
    } catch {}
    charge.raf = requestAnimationFrame(chargeTick);
  });
  logo.addEventListener('pointerup', e => {
    if (e.pointerId === charge.id) chargeEnd(true);
  });
  logo.addEventListener('pointercancel', e => {
    if (e.pointerId === charge.id) chargeEnd(false);
  });
  logo.addEventListener('contextmenu', e => e.preventDefault());
  logo.addEventListener('click', e => {
    if (charge.skipClick) {
      charge.skipClick = false;
      return;
    }
    if (state.privacyOpen) return closePrivacy();
    const tapTime = performance.now();
    tapCount = tapTime - lastTapTime > 1200 ? 1 : tapCount + 1;
    lastTapTime = tapTime;
    if (tapCount === 5) warmDisco();
    if (tapCount >= 10) {
      tapCount = 0;
      startDisco();
    }
    sound.plop(0.3);
    if (reducedMotion) return;
    squishLogo();
    nudgeSign(e.clientX, 18);
    const rect = logo.getBoundingClientRect();
    spillLogoCrumbs(e.clientX - rect.left, e.clientY - rect.top, 14, 1);
  });
}
