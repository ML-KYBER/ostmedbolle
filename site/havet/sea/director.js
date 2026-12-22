import { openSpot } from '../game/daily.js';
import { isDone, isTold, sea, tell } from '../game/state.js';

const QUIET = 17;
const CLEAR = 24;

export const createDirector = ({ ocean, wildlife, drift, traffic, weather, stall }) => {
  let quiet = 0,
    round = 0,
    long = 0;

  const ahead = (away, spread = 0.5) => {
    const { x, z, heading } = ocean.at;
    for (let tries = 0; tries < 12; tries++) {
      const turn = heading + (Math.random() - 0.5) * 2 * spread * (1 + tries * 0.12),
        spot = { x: x - Math.sin(turn) * away, z: z - Math.cos(turn) * away };
      if (ocean.shore.at(spot.x, spot.z) > CLEAR && spot.z > -590 && spot.z < -36) return spot;
    }
    return null;
  };

  const seen = id => sea().animals.includes(id);

  const ideas = [
    {
      id: 'marsvin',
      fits: () => ocean.at.speed > 4 && !wildlife.pod.busy,
      worth: () => (seen('marsvin') ? 1 : 6),
      run: () => wildlife.pod.call() ?? true,
    },
    {
      id: 'hjul',
      fits: () => Boolean(drift.wheel()),
      worth: () => 3,
      run() {
        const spot = ahead(85, 0.35);
        if (spot) Object.assign(drift.wheel(), spot);
        return spot;
      },
    },
    {
      id: 'hornfisk',
      fits: () => true,
      worth: () => 2,
      run() {
        const spot = ahead(30, 0.3);
        if (spot) wildlife.shoal.leap(spot);
        return spot;
      },
    },
    {
      id: 'andet',
      fits: () => long > 60,
      worth: () => (seen('andet') ? 0.5 : 4),
      run() {
        const spot = ahead(75, 0.4);
        if (spot) wildlife.drifter.put(spot);
        return spot;
      },
    },
    {
      id: 'byge',
      fits: () => long > 90 && weather.grey < 0.05 && weather.mist < 0.05,
      worth: () => (isTold('byge') ? 0.6 : 3),
      run() {
        tell('byge');
        weather.startShower();
        return true;
      },
    },
    {
      id: 'hval',
      fits: () => long > 150 && ocean.at.z < -120 && isDone('fyr') && !wildlife.whale.busy,
      worth: () => (seen('pukkelhval') ? 0.7 : 7),
      run() {
        const spot = ahead(95, 0.3);
        if (spot) wildlife.whale.call(spot, ocean.at.heading + Math.PI / 2);
        return spot;
      },
    },
    {
      id: 'skib',
      fits: () => traffic.ships.length > 0,
      worth: () => 1,
      run() {
        const ship = traffic.nearest(ocean.at);
        ship.toot = 0.2;
        return true;
      },
    },
    {
      id: 'butik',
      fits: () => long > 120 && isDone('fyr') && !stall.near,
      worth: () => (isTold('butik') ? 0.8 : 4),
      run() {
        const spot = ahead(90, 0.5);
        if (spot) stall.put(spot);
        return spot;
      },
    },
  ];
  const used = new Map();

  return {
    calm() {
      quiet = 0;
    },
    openSpot,
    update(dt, free) {
      if (!free) return;
      long += dt;
      quiet += dt;
      if (quiet < QUIET) return;
      quiet = QUIET - 6;
      const list = ideas
        .filter(idea => idea.fits())
        .map(idea => ({
          idea,
          weight: idea.worth() / (1 + (used.get(idea.id) ?? 0) * 1.5) + Math.random(),
        }))
        .sort((a, b) => b.weight - a.weight);
      for (const { idea } of list) {
        if (idea.run() === null) continue;
        round += 1;
        used.set(idea.id, (used.get(idea.id) ?? 0) + 1);
        quiet = 0;
        return;
      }
    },
    get rounds() {
      return round;
    },
  };
};
