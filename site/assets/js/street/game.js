import { setupParticles } from './particles.js';
import { setupCheese } from './cheese.js';
import { setupJump } from './jump.js';
import { setupChip } from '../town/chip.js';
import { setupHints } from './hints.js';
import { setupRoofs } from './roofs.js';
import { setupPark } from './park.js';
import { setupNpcs } from './people.js';
import { setupHatter } from './hatter.js';
import { setupLife } from './life.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(hover: none) and (pointer: coarse)');
const MAP_CLASSES = [
  'kort',
  'playing',
  'in-space',
  'privat-ind',
  'velkomst',
  'afgrund-ind',
  'snuppet',
  'husintro',
  'fra-hus-ud',
];

let started = false;

const createFrame = section => {
  const tasks = new Set();
  let raf = 0;
  let last = 0;
  const tick = now => {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    for (const task of [...tasks]) if (!task(dt, now)) tasks.delete(task);
    if (!tasks.size) section.classList.remove('spil-loeb');
    else if (!raf) raf = requestAnimationFrame(tick);
  };
  return {
    add(task) {
      tasks.add(task);
      if (raf) return;
      last = performance.now();
      section.classList.add('spil-loeb');
      raf = requestAnimationFrame(tick);
    },
    stop() {
      tasks.clear();
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      section.classList.remove('spil-loeb');
    },
  };
};

const spriteUrl = () =>
  document.querySelector('.gade use')?.getAttribute('href')?.split('#')[0] || 'assets/gade.svg';

const build = (section, undo) => {
  const root = document.documentElement;
  const frame = createFrame(section);
  undo.push(() => frame.stop());
  let boxOpen = false;
  let askBox = () => false;
  const opened = () => (boxOpen = true);
  const closed = () => (boxOpen = false);
  document.addEventListener('dialogue:open', opened);
  document.addEventListener('dialogue:close', closed);
  undo.push(() => {
    document.removeEventListener('dialogue:open', opened);
    document.removeEventListener('dialogue:close', closed);
  });
  import('../town/dialogue.js').then(
    module => (askBox = module.dialogueOpen),
    () => {},
  );
  const busy = () =>
    boxOpen ||
    askBox() ||
    section.classList.contains('spil-kort') ||
    MAP_CLASSES.some(name => root.classList.contains(name)) ||
    Boolean(section.closest('[inert]')) ||
    Boolean(document.querySelector('dialog:modal'));
  const walker = section.querySelector('.bollenaut');
  const strip = section.querySelector('.gade-strip');
  if (!walker || !strip) throw new Error('town missing');
  const layer = document.createElement('div');
  layer.className = 'spil-lag';
  layer.setAttribute('aria-hidden', 'true');
  section.append(layer);
  undo.push(() => layer.remove());
  const ctx = { section, strip, walker, layer, frame, busy, calm, coarse, sprite: spriteUrl() };
  const particles = setupParticles(ctx);
  let jump = null;
  const cheese = setupCheese({ ...ctx, particles, height: () => (jump ? jump.height() : 0) });
  undo.push(cheese.dispose);
  const chip = setupChip({ ...ctx, particles, cheese });
  undo.push(chip.dispose);
  const hints = setupHints({ ...ctx, chip });
  undo.push(hints.dispose);
  jump = setupJump({
    ...ctx,
    particles,
    onJump: () => hints.use('hop'),
    onMove: cheese.check,
  });
  undo.push(jump.dispose);
  const roofs = setupRoofs(ctx);
  undo.push(roofs.dispose);
  const park = setupPark(ctx);
  undo.push(park.dispose);
  const npcs = setupNpcs(ctx);
  undo.push(npcs.dispose);
  const hatter = setupHatter(ctx);
  undo.push(hatter.dispose);
  const life = setupLife(ctx);
  undo.push(life.dispose);
  const steal = () =>
    import('../heist/heist.js')
      .then(heist => heist.startHeist({ ...ctx, jump, particles }))
      .catch(() => {});
  document.addEventListener('kiosk:tyveri', steal);
  undo.push(() => document.removeEventListener('kiosk:tyveri', steal));
  section.classList.add('spil');
  undo.push(() => section.classList.remove('spil'));
};

export function startStreetGame() {
  if (started) return;
  const section = document.querySelector('section.gade');
  if (!section) return;
  started = true;
  const undo = [];
  try {
    build(section, undo);
  } catch (error) {
    for (const step of undo.reverse()) {
      try {
        step();
      } catch (problem) {}
    }
    started = false;
  }
}
