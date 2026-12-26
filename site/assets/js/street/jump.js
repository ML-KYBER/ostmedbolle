import { sound } from '../core/sound.js';

const JUMP_KEYS = new Set([' ', 'Spacebar', 'ArrowUp', 'w', 'W']);
const FOCUSED =
  'button, a, input, textarea, select, summary, dialog, [contenteditable], [role="button"], [role="link"], [role="menuitem"], [role="tab"]';
const SWIPE_UP = 26;
const BUFFER = 0.15;

export function setupJump({ section, walker, frame, busy, calm, particles, onJump, onMove }) {
  let air = false;
  let height = 0;
  let speed = 0;
  let squash = 0;
  let squashSpeed = 0;
  let held = false;
  let cut = false;
  let queued = -1;
  let size = 100;
  let feet = { x: 0, y: 0 };
  let shown = false;
  let dropping = false;

  const shadow = document.createElement('i');
  shadow.className = 'spring-skygge';
  walker.prepend(shadow);

  const render = () => {
    const sy = 1 + squash;
    const sx = 1 - squash * (squash < 0 ? 0.75 : 0.5);
    walker.style.setProperty('--hy', height.toFixed(1));
    walker.style.setProperty('--sx', sx.toFixed(3));
    walker.style.setProperty('--sy', sy.toFixed(3));
    if (!shown) {
      shown = true;
      walker.classList.add('hopper');
    }
  };
  const clear = () => {
    shown = false;
    walker.classList.remove('hopper');
    for (const name of ['--hy', '--sx', '--sy']) walker.style.removeProperty(name);
  };

  const measure = () => {
    size = walker.offsetHeight || 100;
    const box = walker.getBoundingClientRect();
    feet = { x: box.left + box.width / 2, y: box.bottom + size * 0.06 };
  };

  const land = () => {
    const impact = Math.min(1, Math.abs(speed) / (size * 8));
    air = false;
    height = 0;
    squash = -0.12 - 0.2 * impact;
    squashSpeed = 0;
    const box = walker.getBoundingClientRect();
    particles.puff(box.left + box.width / 2, feet.y);
    if (queued >= 0 && performance.now() - queued < BUFFER * 1000) start();
    queued = -1;
    if (dropping) {
      dropping = false;
      section.dispatchEvent(new CustomEvent('street:landed'));
    }
  };

  const step = dt => {
    if (air) {
      const near = Math.abs(speed) < size * 1.1 ? 0.5 : 1;
      const pull = size * 28 * near * (speed < 0 ? 1.3 : 1);
      if (!held && !cut && speed > size * 6.7) {
        speed = size * 6.7;
        cut = true;
      }
      speed -= pull * dt;
      height += speed * dt;
      if (height <= 0) land();
    }
    const stretch = air ? Math.min(1, Math.abs(speed) / (size * 7)) * 0.16 : 0;
    squashSpeed += (-420 * (squash - stretch) - 24 * squashSpeed) * dt;
    squash += squashSpeed * dt;
    render();
    onMove();
    const moving = air || Math.abs(squash) > 0.004 || Math.abs(squashSpeed) > 0.05;
    if (!moving) {
      squash = 0;
      squashSpeed = 0;
      clear();
    }
    return moving;
  };

  const start = () => {
    measure();
    air = true;
    cut = false;
    height = 0;
    speed = size * 7.2;
    squash = -0.22;
    squashSpeed = 0;
    particles.puff(feet.x, feet.y);
    if (sound.live) {
      sound.tone('sine', 300, 560, 0.13, 0.09);
      sound.tone('triangle', 560, 760, 0.07, 0.04, 0.05);
    }
    onJump();
    frame.add(step);
  };

  const jump = () => {
    if (calm.matches || busy()) return false;
    if (air) {
      if (height < size * 0.35 && speed < 0) queued = performance.now();
      return false;
    }
    start();
    return true;
  };

  const onKey = event => {
    if (!JUMP_KEYS.has(event.key)) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.defaultPrevented || calm.matches || busy()) return;
    if (event.target instanceof Element && event.target.closest(FOCUSED)) return;
    event.preventDefault();
    if (event.repeat) return;
    held = true;
    jump();
  };
  const onKeyUp = event => {
    if (JUMP_KEYS.has(event.key)) held = false;
  };

  let track = null;
  const down = event => {
    if (event.pointerType === 'mouse' || calm.matches) return;
    if (
      event.target instanceof Element &&
      event.target.closest('.by-chip-vaerk, input, textarea, select')
    )
      return;
    track = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const move = event => {
    if (!track || event.pointerId !== track.id) return;
    const dy = event.clientY - track.y;
    const dx = event.clientX - track.x;
    if (dy < -SWIPE_UP && -dy > Math.abs(dx) * 1.3) {
      track = null;
      held = true;
      jump();
    }
  };
  const up = event => {
    if (track && event.pointerId === track.id) track = null;
  };

  const fall = event => {
    if (calm.matches) return;
    const push = event.detail.push || 0;
    measure();
    air = true;
    cut = true;
    queued = -1;
    dropping = true;
    height = event.detail.height;
    speed = push * size;
    squash = push ? -0.2 : 0.12;
    squashSpeed = 0;
    if (push) {
      particles.crumbs(feet.x, feet.y - size * 0.4, 10);
      if (sound.live) {
        sound.tone('sine', 130, 520, 0.22, 0.1);
        sound.tone('triangle', 520, 780, 0.1, 0.04, 0.14);
      }
    }
    frame.add(step);
  };

  addEventListener('keydown', onKey);
  addEventListener('keyup', onKeyUp);
  section.addEventListener('pointerdown', down);
  section.addEventListener('pointermove', move);
  section.addEventListener('pointerup', up);
  section.addEventListener('pointercancel', up);
  section.addEventListener('street:fall', fall);

  return {
    height: () => height,
    size: () => size,
    jump,
    dispose() {
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKeyUp);
      section.removeEventListener('pointerdown', down);
      section.removeEventListener('pointermove', move);
      section.removeEventListener('pointerup', up);
      section.removeEventListener('pointercancel', up);
      section.removeEventListener('street:fall', fall);
      shadow.remove();
      clear();
    },
  };
}
