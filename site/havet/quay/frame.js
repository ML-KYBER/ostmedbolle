import { cardOpen } from '../cards/card.js';
import { sea } from '../game/state.js';
import { STOPS, nearStop } from './stops.js';

const WAVE = 0.55;
const LIT = ['tavle', 'baadhus'];

export const createFrame = quay => {
  const { state, root, scene, actors, gull, camera, walking, flight, captain } = quay;
  const { stops, call, input, errands, interrupt, quiet } = quay;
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
    const holding = input.holdingAt;
    if (holding !== null && !captain.talking) walking.go(holding);
    const { push } = input;
    walking.update(dt, push && !interrupt() ? 0 : push);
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
    if (state.greeted || captain.talking || stop?.id !== 'kaptajn') return;
    if (!sea().met) {
      walking.stop();
      input.release();
      errands.talk('tellStory');
      return;
    }
    const passing = walking.waiting && walking.waiting !== 'kaptajn';
    if (!passing && !hero.moving) errands.talk('greet');
  };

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
    const alone = !sea().met && !captain.talking && !state.casting && !flight.on && !cardOpen();
    call.update(dt, alone && !hero.moving);
    if (!state.casting) {
      gull.update(dt, hero.x, quiet());
      if (alone)
        actors.pose(!quiet() && Math.floor(clock / WAVE) % 3 ? 'kaptajn-peger' : 'kaptajn');
    }
    camera.update(dt, {
      hero,
      talking: captain.talking,
      focus: state.focused,
      locked: state.casting,
      quiet: quiet(),
    });
    actors.paint(hero);
  };

  return {
    start() {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    },
    stop: () => cancelAnimationFrame(frame),
  };
};
