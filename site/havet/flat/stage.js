import { createCamera } from './camera.js';
import { createDom } from './dom.js';
import { roundLines } from './draw.js';
import { createInput } from './input.js';
import { LINES } from './lines.js';
import { createParticles } from './particles.js';
import { createWalker } from './walker.js';

const STEP = 1 / 120;
const LONGEST = 0.1;

const snap = seconds => {
  const steps = Math.round(seconds / STEP);
  return steps && Math.abs(seconds - steps * STEP) < 0.0022 ? steps * STEP : seconds;
};

export const createStage = async (id, options) => {
  const { host, night = false, still = false, hat = null, sound, onEvent, probe } = options;
  const dom = createDom(host, LINES.fælles, still);
  const ctx = dom.canvas.getContext('2d', { alpha: false });
  const input = createInput(dom.canvas);
  const camera = createCamera(still);
  const particles = createParticles(still);
  const view = { w: 1, h: 1, dpr: 1 };
  let mission = null;
  let request = 0;
  let last = 0;
  let rest = 0;
  let gone = false;

  const stage = {
    ctx,
    input,
    camera,
    particles,
    view,
    night,
    still,
    dom,
    lines: LINES[id],
    shared: LINES.fælles,
    easy: options.easy ?? 0,
    best: options.best ?? null,
    sixes: options.sixes ?? [],
    time: 0,
    walker: null,
    probe: value => probe?.(value),
    sound: (name, details) => sound?.play?.(name, details),
    event: (name, detail) => onEvent?.(name, detail),
  };

  const measure = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (w === view.w && h === view.h && dpr === view.dpr) return;
    Object.assign(view, { w, h, dpr });
    dom.canvas.width = Math.round(w * dpr);
    dom.canvas.height = Math.round(h * dpr);
    mission?.resize?.(view);
    if (mission) paint();
  };

  const paint = () => {
    camera.screen(ctx, view);
    roundLines(ctx);
    mission.draw(ctx, view);
  };

  const frame = now => {
    if (gone || document.hidden) return;
    request = requestAnimationFrame(frame);
    rest += Math.min(LONGEST, snap((now - last) / 1000));
    last = now;
    while (rest >= STEP - 1e-6 && !gone) {
      rest -= STEP;
      stage.time += STEP;
      mission.step(STEP);
      particles.step(STEP);
      camera.step(STEP);
    }
    if (!gone) paint();
  };

  const wake = () => {
    cancelAnimationFrame(request);
    input.release();
    if (gone || document.hidden || !mission) return;
    last = performance.now();
    request = requestAnimationFrame(frame);
  };

  const watcher = new ResizeObserver(measure);
  measure();
  watcher.observe(host);
  document.addEventListener('visibilitychange', wake);

  stage.start = next => {
    mission = next;
    mission.resize?.(view);
    dom.canvas.focus({ preventScroll: true });
    wake();
  };

  stage.destroy = () => {
    gone = true;
    cancelAnimationFrame(request);
    watcher.disconnect();
    document.removeEventListener('visibilitychange', wake);
    input.destroy();
    dom.destroy();
  };

  const [walker] = await Promise.all([
    createWalker(hat, Math.min(3, 1.5 * view.dpr)).catch(() => null),
    document.fonts.load("400 40px 'Caveat Brush'").catch(() => null),
  ]);
  stage.walker = walker ?? { draw: () => {} };
  return stage;
};
