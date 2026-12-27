import { dayKey } from '../game/daily.js';
import { QUAY } from '../game/lines.js';
import { isDone, loadFreight, meetCaptain, sea } from '../game/state.js';
import { SEATED } from './actors.js';
import { STOPS } from './stops.js';

const BOARD = 0.6;
const SETTLE = 450;
const CAPTAIN = STOPS.find(stop => stop.id === 'kaptajn');

export const createErrands = quay => {
  const { state, root, actors, gull, camera, walking, flight, captain, play, quiet } = quay;
  const { hero } = walking;

  const sailOut = () => {
    actors.aboard(true);
    root.classList.add('sejler');
    play('sail');
    setTimeout(
      () => {
        if (!state.casting || !state.active) return;
        root.classList.add('stille');
        gull.show(false);
        camera.cut();
        quay.onReady();
      },
      quiet() ? 0 : SETTLE,
    );
  };

  const castOff = () => {
    if (state.casting) return;
    state.casting = true;
    captain.drop();
    walking.halt();
    quay.stops.light(null);
    quay.onCastOff();
    camera.toFrame(quiet() ? 0 : BOARD);
    if (quiet()) {
      sailOut();
      return;
    }
    const from = { x: hero.x, up: hero.up };
    hero.facing = 1;
    play('splash', { size: 0.2 });
    flight.start({ from, to: SEATED, seconds: BOARD, arc: 120, then: sailOut });
  };

  const talk = async () => {
    const kind = sea().met ? 'greet' : 'tellStory';
    state.greeted = true;
    state.telling = kind === 'tellStory';
    if (state.telling) meetCaptain();
    const { home } = state;
    state.home = false;
    const answer = await captain[kind]({ home });
    state.telling = false;
    if (answer === 'fragt') loadFreight(dayKey());
    if (answer === 'los' || answer === 'fragt') castOff();
  };

  const visits = {
    by: walking.leave,
    tavle() {
      play('paper');
      quay.onOpen('tavle');
    },
    baadhus() {
      if (!isDone('fyr')) {
        captain.remark(QUAY.shut);
        return;
      }
      play('paper');
      quay.onOpen('butik');
    },
    kaptajn() {
      hero.facing = 1;
      talk();
    },
    jolle() {
      if (sea().met) castOff();
      else choose(CAPTAIN);
    },
  };

  const visit = id => {
    if (!state.casting) visits[id]();
  };

  const interrupt = () => {
    captain.drop();
    actors.pose('kaptajn');
  };

  const choose = stop => {
    if (state.casting || state.telling) return;
    if (captain.talking) {
      if (stop.id === 'kaptajn') return;
      interrupt();
    }
    if (stop.id === 'by') {
      walking.leave();
      return;
    }
    if (quiet()) walking.put(stop.at);
    if (Math.abs(hero.x - stop.at) < 8) visit(stop.id);
    else walking.go(stop.at, stop.id);
  };

  return { talk, visit, choose, interrupt };
};
