import { query } from '../core/dom.js';
import { state } from '../core/state.js';
import { pushTargets } from '../front/map-dive.js';

const STEPS = 20;
const FADE_FROM = 0.72;
const LET_GO = 0.4;
const BLUR = 5;
const LIGHT = ['#fff3cf', '#ffd98a'];

export const smooth = u => u * u * (3 - 2 * u);
export const dive = u => u ** 1.7;

export const pointOn = (item, [x, y]) => {
  const facade = item.querySelector('.facade');
  const box = facade.getBoundingClientRect();
  const view = facade.viewBox.baseVal;
  return [
    box.left + ((x - view.x) / view.width) * box.width,
    box.top + ((y - view.y) / view.height) * box.height,
  ];
};
export const unitOn = item => {
  const facade = item.querySelector('.facade');
  return facade.getBoundingClientRect().width / facade.viewBox.baseVal.width;
};

export const makeCamera = ({ aim, to, zoom, at, run, ease = smooth }) => {
  const free = [0, 1].map(axis => (zoom * aim[axis] - to[axis]) / (zoom - 1));
  const fixed = [innerWidth, innerHeight].map((size, axis) =>
    Math.min(size, Math.max(0, free[axis])),
  );
  const scales = Array.from({ length: STEPS + 1 }, (_, i) => zoom ** ease(i / STEPS));
  return { fixed, free, scales, zoom, at, run };
};

export const follow = ({ fixed, free, scales, zoom }, point) => {
  const place = (centre, scale) => centre.map((c, axis) => c + scale * (point[axis] - c));
  const end = place(free, zoom);
  return {
    end,
    frames: scales.map((scale, i) => {
      const drift = smooth(Math.max(0, (i / STEPS - LET_GO) / (1 - LET_GO)));
      const held = place(fixed, scale);
      const [x, y] = place(free, scale).map((own, axis) => held[axis] + drift * (own - held[axis]));
      return {
        transform: `translate(${(x - end[0]).toFixed(1)}px,${(y - end[1]).toFixed(1)}px) scale(${(scale / zoom).toFixed(4)})`,
      };
    }),
  };
};

export const pushTown = (camera, compact) => {
  const targets = pushTargets();
  const boxes = targets.map(target => target.getBoundingClientRect());
  const frames = camera.scales.map((scale, i) => {
    const share = i / STEPS;
    const gone = Math.max(0, (share - FADE_FROM) / (1 - FADE_FROM));
    const frame = { scale: scale.toFixed(3), opacity: 1 - gone };
    if (!compact) frame.filter = `blur(${(BLUR * share * share).toFixed(2)}px)`;
    return frame;
  });
  return window.bmoDoor.player(
    targets.map((target, i) => {
      target.style.willChange = 'transform, opacity';
      target.style.transformOrigin = `${Math.round(camera.fixed[0] - boxes[i].left)}px ${Math.round(camera.fixed[1] - boxes[i].top)}px`;
      return { node: target, move: { k: frames, at: camera.at, run: camera.run, fill: 'both' } };
    }),
  );
};
export const releaseTown = push => {
  push?.clear();
  for (const target of pushTargets()) {
    target.style.transformOrigin = '';
    target.style.willChange = '';
  }
};

export const openDoor = (item, light = LIGHT) => {
  const leaf = item.querySelector('.doerblad');
  if (!leaf) return { moves: [], undo: () => {} };
  let glow = leaf.previousElementSibling;
  if (!glow?.classList.contains('doer-lys')) {
    glow = document.createElement('i');
    glow.className = 'doer-lys';
    glow.setAttribute('aria-hidden', 'true');
    leaf.before(glow);
  }
  glow.style.background = `radial-gradient(120% 80% at 50% 100%, ${light[0]}, ${light[1]} 75%)`;
  const swing = ['perspective(500px) rotateY(0deg)', 'perspective(500px) rotateY(-82deg)'];
  return {
    moves: [
      { node: glow, move: { k: { opacity: [0, 1] }, at: 0, run: 260, fill: 'both' } },
      {
        node: leaf,
        move: {
          k: { transform: swing },
          at: 0,
          run: 460,
          ease: 'cubic-bezier(.35,.9,.35,1.12)',
          fill: 'both',
        },
      },
    ],
    undo: () => (glow.style.background = ''),
  };
};

export const stepIn = item => {
  const walker = query('.bollenaut');
  const leaf = item.querySelector('.doerblad');
  if (!walker || !leaf) return { moves: [], undo: () => {} };
  const from = walker.getBoundingClientRect();
  const to = leaf.getBoundingClientRect();
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  if (Math.abs(dx) > to.width * 2) return { moves: [], undo: () => {} };
  const walks = walker.classList.contains('gaar');
  walker.classList.add('gaar');
  const at = (share, lift, scale, opacity) => ({
    transform: `translate(${(dx * share).toFixed(1)}px,${lift}px) scale(${scale})`,
    opacity,
  });
  const k = [at(0, 0, 1, 1), at(0.6, -5, 0.94, 1), at(1, -9, 0.84, 1), at(1, -11, 0.78, 0)];
  const move = { k, at: 60, run: 460, ease: 'ease-in-out', fill: 'both' };
  return { moves: [{ node: walker, move }], undo: () => walker.classList.toggle('gaar', walks) };
};

export const hushTown = item => {
  const canvas = state.introFullscreen;
  const paused = [];
  state.introFullscreen = true;
  for (const animation of document.getAnimations()) {
    const target = animation.effect?.target;
    if (
      animation.playState === 'running' &&
      target?.matches?.('svg.tp') &&
      !item.contains(target)
    ) {
      animation.pause();
      paused.push(animation);
    }
  }
  return () => {
    state.introFullscreen = canvas;
    for (const animation of paused) if (animation.playState === 'paused') animation.play();
  };
};
