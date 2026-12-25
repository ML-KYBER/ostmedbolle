import * as THREE from '../../assets/three/three.module.min.js';
import { NICHES_PER_TURN } from '../scene/layout.js';
import { WALK_RADIUS, polar } from '../scene/measures.js';

const SLOT_ANGLE = (Math.PI * 2) / NICHES_PER_TURN;
const SCOPE = { slots: 2.6, out: 0.21, high: 1.02 };
const EDGE = 8;
const SETTLE_MS = 1400;

export const createScopeLink = (host, stage, layout) => {
  const link = document.createElement('a'),
    spot = new THREE.Vector3(
      ...polar(WALK_RADIUS + SCOPE.out, SCOPE.slots * SLOT_ANGLE, SCOPE.high),
    );
  let last = 0;
  link.className = 'kikkert';
  link.id = 'kikkert';
  link.href = '../galaksen/';
  link.textContent = 'Se galaksen';
  link.hidden = true;
  host.append(link);

  let again = 0,
    until = 0,
    held = false;

  const follow = () => {
    place(last, false);
    if (performance.now() < until) again = requestAnimationFrame(follow);
  };

  const place = (slot, retry = true) => {
    const atTop = slot >= layout.topSlot - 0.5;
    if (held && atTop) return;
    held = false;
    last = slot;
    link.hidden = !atTop;
    if (retry) {
      cancelAnimationFrame(again);
      if (atTop) {
        until = performance.now() + SETTLE_MS;
        again = requestAnimationFrame(follow);
      }
    }
    if (!atTop) return;
    stage.camera.updateMatrixWorld();
    stage.camera.matrixWorldInverse.copy(stage.camera.matrixWorld).invert();
    const point = spot.clone().project(stage.camera),
      width = innerWidth,
      height = innerHeight,
      half = link.offsetWidth / 2,
      x = Math.min(width - EDGE - half, Math.max(EDGE + half, ((point.x + 1) / 2) * width)),
      y = ((1 - point.y) / 2) * height;
    link.style.left = `${x}px`;
    link.style.top = `${y}px`;
  };

  addEventListener('resize', () => requestAnimationFrame(() => place(last)));

  return {
    element: link,
    place,
    hide: () => {
      held = true;
      until = 0;
      cancelAnimationFrame(again);
      link.hidden = true;
    },
  };
};
