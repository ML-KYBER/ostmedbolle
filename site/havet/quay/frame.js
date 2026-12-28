import { sea } from '../game/state.js';
import { STOPS, nearStop } from './stops.js';

const WAVE = 0.55;
const LIT = ['tavle', 'baadhus'];

export const createFrame = quay => {
  const { state, root, scene, actors, gull, camera, walking, flight, captain } = quay;
  const { stops, call, arrows, errands, blocked, quiet } = quay;
  const { hero } = walking;
  let frame = 0;
  let last = 0;
  let clock = 0;

  const move = dt => {
    if (flight.on) {
      flight.update(dt);
      return;
    }
    if (state.casting) return;
    if (blocked()) walking.halt();
    walking.update(dt, quiet());
  };

  const lightUp = stop => {
    const shut = stop?.id === 'baadhus' && !sea().met;
    const shown =
      state.focused ??
      STOPS.find(({ id }) => id === state.hovered) ??
      (captain.talking || shut ? null : stop);
    const lit = shown?.id;
    stops.light(shown);
    actors.captain.classList.toggle('naer', lit === 'kaptajn');
    for (const id of LIT)
      for (const node of scene.nodesOf(id)) node.classList.toggle('naer', lit === id);
    root.classList.toggle('naer-jolle', lit === 'jolle');
  };

  const meet = stop => {
    if (sea().met || state.greeted || blocked() || stop?.id !== 'kaptajn') return;
    if (walking.waiting === stop.id) return;
    walking.halt();
    errands.talk();
  };

  const waitsForVisitor = () => !sea().met && !flight.on && !blocked();
  const newsToShow = () => (state.greeted || captain.talking || state.casting ? '' : state.news);

  const tick = now => {
    if (!state.active) return;
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    clock += dt;
    move(dt);
    if (!state.casting && !flight.on) {
      const stop = nearStop(hero.x);
      lightUp(stop);
      meet(stop);
    }
    const alone = waitsForVisitor();
    call.update(dt, { alone: alone && !hero.moving, news: newsToShow() });
    if (!state.casting) {
      gull.update(dt, hero.x, quiet());
      if (alone)
        actors.pose(!quiet() && Math.floor(clock / WAVE) % 3 ? 'kaptajn-peger' : 'kaptajn');
    }
    camera.update(dt, {
      x: flight.goal ?? hero.x,
      talking: captain.talking,
      skyward: quay.sky.spokenOf,
      locked: state.casting || flight.waiting,
      quiet: quiet(),
    });
    actors.paint(hero);
    arrows(hero.x);
  };

  return {
    start() {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    },
    stop: () => cancelAnimationFrame(frame),
    awake: () => clock * 1000,
  };
};
