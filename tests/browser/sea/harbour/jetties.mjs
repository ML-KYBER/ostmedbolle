import { check } from '../common.mjs';

const ISLANDS = ['fyr', 'ost', 'smoer', 'hvede'];
const HALF_HULL = 0.85;

/** Only what stands still is left in the water, so each run is the same. */
const clearWater = page =>
  page.evaluate(() => {
    const voyage = window.havet.voyage();
    const { obstacles } = voyage.ocean.motion;
    voyage.stop();
    obstacles.push(...obstacles.splice(0).filter(({ kind }) => kind === 'jetty'));
  });

/** Sails hard at a jetty from both sides and at its end. How near does the middle of the boat come? */
const sailInto = (page, id) =>
  page.evaluate(name => {
    const { motion, places, at } = window.havet.voyage().ocean;
    const place = places.get(name);
    const { x, to, width } = place.jetty;
    const beside = to - 1.6;
    return [
      ['left', { x: x - 9, z: beside }, { x, z: beside }],
      ['right', { x: x + 9, z: beside }, { x, z: beside }],
      ['the sea', { x, z: to + 10 }, { x, z: to }],
    ].map(([side, from, aim]) => {
      const [start, end] = [place.out(from), place.out(aim)];
      motion.place(start.x, start.z, Math.atan2(start.x - end.x, start.z - end.z), 6);
      let nearest = Infinity;
      for (let i = 0; i < 240; i++) {
        motion.update(1 / 60, i / 60, { throttle: 1, wheel: 0, aim: null });
        const spot = place.into(at);
        nearest = Math.min(nearest, Math.max(Math.abs(spot.x - x) - width / 2, spot.z - to));
      }
      return { side, nearest };
    });
  }, id);

export const solid = async page => {
  await clearWater(page);
  for (const id of ISLANDS)
    for (const { side, nearest } of await sailInto(page, id))
      check(`jetty at ${id}: stops the boat from ${side}`, nearest > HALF_HULL, nearest);
};

/** Lays the boat at an island from all the places near it where it can be asked to. */
const layAlongside = (page, id) =>
  page.evaluate(name => {
    const voyage = window.havet.voyage();
    const { motion, places, at, shore } = voyage.ocean;
    const place = places.get(name);
    const { x, to, width } = place.jetty;
    const { dock } = place;
    const berth = place.into(dock);
    const seen = { glides: 0, nearest: Infinity, longest: 0, off: 0 };
    const glide = (spot, heading) => {
      motion.place(spot.x, spot.z, heading, 2);
      let there = false;
      let time = 0;
      voyage.docking.into(place, () => (there = true));
      while (!there && time < 6) {
        voyage.docking.update(1 / 60);
        motion.update(1 / 60, time, { throttle: 0, wheel: 0, aim: null });
        time += 1 / 60;
        const now = place.into(at);
        const beside = Math.max(0, Math.abs(now.x - x) - width / 2);
        seen.nearest = Math.min(seen.nearest, Math.hypot(beside, Math.max(0, now.z - to)));
      }
      seen.glides++;
      seen.longest = Math.max(seen.longest, time);
      seen.off = Math.max(seen.off, Math.hypot(at.x - dock.x, at.z - dock.z));
    };
    for (let dx = -15; dx <= 15; dx += 3)
      for (let dz = -15; dz <= 15; dz += 3) {
        const [ax, az] = [berth.x + dx, berth.z + dz];
        const spot = place.out({ x: ax, z: az });
        const onJetty = Math.abs(ax - x) < width / 2 + 1.6 && az < to + 1.6;
        if (Math.hypot(dx, dz) > 15 || onJetty || shore.at(spot.x, spot.z) < 1.4) continue;
        for (const heading of [0, 1.6, 3.1, -1.6]) glide(spot, heading);
      }
    return seen;
  }, id);

export const alongside = async page => {
  await clearWater(page);
  for (const id of ISLANDS) {
    const { glides, nearest, longest, off } = await layAlongside(page, id);
    check(`landing at ${id}: goes round the jetty`, glides > 80 && nearest > HALF_HULL, nearest);
    check(`landing at ${id}: ends at its dock`, off < 0.1 && longest < 3, `${off} m, ${longest} s`);
  }
};

/** Sets a course for a place from the water all round it. */
const findWay = (page, id) =>
  page.evaluate(name => {
    const { pilot, ocean } = window.havet.voyage();
    const { motion, places, shore } = ocean;
    const place = places.get(name);
    const lost = [];
    let longest = 0;
    let starts = 0;
    for (let degrees = 0; degrees < 360; degrees += 15) {
      const turn = (degrees * Math.PI) / 180;
      const spot = far => ({
        x: place.x + Math.cos(turn) * far,
        z: place.z + Math.sin(turn) * far,
      });
      let far = place.shore + 3;
      while (far < 60 && shore.at(spot(far).x, spot(far).z) < 2.5) far += 0.5;
      const { x, z } = spot(far);
      if (z > 18) continue;
      starts++;
      motion.place(x, z, turn, 0);
      let there = false;
      let time = 0;
      pilot.to(place.dock, () => (there = true));
      for (; !there && time < 40; time += 1 / 60) {
        const input = pilot.steer();
        if (!there) motion.update(1 / 60, time, input);
      }
      pilot.stop();
      if (!there) lost.push(degrees);
      longest = Math.max(longest, time);
    }
    return { starts, lost, longest };
  }, id);

export const findsWay = async page => {
  await clearWater(page);
  for (const id of ['havn', ...ISLANDS]) {
    const { starts, lost, longest } = await findWay(page, id);
    check(`autopilot to ${id}: arrives from all round it`, starts > 12 && !lost.length, lost);
    check(`autopilot to ${id}: within 20 s`, longest < 20, longest);
  }
};
