import { isDone } from '../game/state.js';
import {
  createCrab,
  createCreature,
  createFloaters,
  createJellies,
  createPerched,
  createSoarers,
  ease,
  near,
} from './creature.js';
import { createFollower } from './follower.js';
import { createDrifter, createGhost, createPod, createShoal, createWhale } from './roamers.js';

export const createSeals = ({ ocean, sound }) => {
  const home = ocean.places.get('sael'),
    spots = home.parts.spots,
    all = ['spaettet', 'graasael', 'spaettet'].map((id, i) => {
      const at = home.out(spots[i]);
      return Object.assign(
        createCreature(ocean, id, { scale: 1.5, range: 120, lift: id === 'graasael' ? 0.7 : 0.5 }),
        {
          home: { x: at.x, y: spots[i].y, z: at.z },
          x: at.x,
          y: spots[i].y,
          z: at.z,
          rest: home.turn + Math.PI + (i - 1) * 0.6,
          heading: home.turn + Math.PI + (i - 1) * 0.6,
          alert: 0,
          under: 0,
        },
      );
    });
  return {
    all,
    dive(one, seconds = 9) {
      if (one.under > 0) return;
      one.under = seconds;
      ocean.rings.add(one.x, one.z, { size: 2.2 });
      sound.play('plask', { size: 0.5 });
    },
    bark: () => sound.play('sael'),
    update(dt, time) {
      const boat = ocean.at;
      for (const one of all) {
        one.away = near(one.home, boat);
        one.shown = one.away < 330;
        if (!one.shown) {
          one.place(dt, time);
          continue;
        }
        one.under = Math.max(0, one.under - dt);
        const gone = one.under > 0.8;
        one.alert += ((one.away < 42 ? 1 : 0) - one.alert) * ease(dt, 0.5);
        const wanted = gone ? -2.6 : one.home.y;
        one.y += (wanted - one.y) * ease(dt, gone ? 0.25 : 0.5);
        one.x = one.home.x;
        one.z = one.home.z;
        const face = Math.atan2(-(boat.x - one.x), -(boat.z - one.z));
        one.turnTo(one.alert > 0.5 ? face : one.rest, dt, 1.4);
        one.model.pose(one.alert > 0.5 ? 'kig' : 'lig', 1);
        one.place(dt, time);
      }
    },
  };
};

export const createWildlife = ({ ocean, sound, onSplit }) => {
  const perch = ocean.places.get('vrag').parts.perch ?? ocean.places.get('vrag').parts.deck,
    pod = createPod({ ocean, sound }),
    shoal = createShoal({ ocean, sound }),
    whale = createWhale({ ocean, sound }),
    drifter = createDrifter({ ocean }),
    ghost = createGhost({ ocean, onSplit }),
    seals = createSeals({ ocean, sound }),
    follower = createFollower({ ocean, sound }),
    groups = [
      pod,
      shoal,
      whale,
      drifter,
      ghost,
      seals,
      follower,
      createFloaters(ocean, 'svane'),
      createFloaters(ocean, 'edderfugl'),
      createJellies(ocean),
      createCrab(ocean),
      createPerched(ocean, 'skarv', { place: 'vrag', spot: perch, poses: ['toer', 'toer', 'sid'] }),
      createSoarers(ocean, 'maage', {
        place: 'ost',
        count: 3,
        scale: 1.5,
        wide: 27,
        high: 21,
        pace: 0.34,
        range: 110,
      }),
      createSoarers(ocean, 'oern', {
        place: 'hvede',
        count: 1,
        scale: 1.9,
        wide: 34,
        high: 27,
        pace: 0.22,
        range: 140,
      }),
    ],
    all = groups.flatMap(group => group.all);
  let night = false,
    open = false,
    called = 0,
    podRest = 24;

  return {
    pod,
    shoal,
    whale,
    drifter,
    ghost,
    seals,
    follower,
    all: () => all,
    setNight(on) {
      night = on;
    },
    horn(deep) {
      if (pod.busy) pod.call(10);
      else if (deep && open && called <= 0) {
        called = 22;
        pod.call(14);
        if (isDone('sael')) follower.call();
      }
      for (const seal of seals.all) if (seal.away < 60 && !isDone('sael')) seals.dive(seal, 6);
    },
    update(dt, time, wild) {
      open = wild;
      called -= dt;
      podRest -= dt;
      if (wild && podRest <= 0 && !pod.busy && ocean.at.speed > 6) {
        podRest = 75 + Math.random() * 40;
        pod.call();
      }
      for (const group of groups) group.update(dt, time, night);
    },
  };
};
