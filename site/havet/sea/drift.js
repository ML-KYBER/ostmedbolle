import { bottlesFor, dayKey, openSpot, seededFrom } from '../game/daily.js';
import { bottlesTaken, isDone, sea } from '../game/state.js';
import { buildAfloat, poolAfloat } from '../models/afloat/index.js';

const SLICES = 44;
const SEEN = 170;
const REACH = { skive: 2.5, net: 8.5, hjul: 3.2, flaske: 3.2, and: 3.4, saek: 3.6 };
const LANES = [
  ['fyr', 'ost'],
  ['ost', 'sael'],
  ['sael', 'hvede'],
  ['fyr', 'smoer'],
  ['smoer', 'vrag'],
  ['sael', 'vrag'],
  ['hvede', 'storm'],
  ['vrag', 'seks'],
  ['storm', 'seks'],
  ['havn', 'ost'],
  ['smoer', 'ukendt'],
];
const BUOYS = [
  ['boeje-groen', -8, -46],
  ['boeje-roed', 8, -46],
  ['boeje-groen', -17, -70],
  ['boeje-roed', -1, -73],
  ['boeje-roed', 62, -112],
  ['boeje-groen', -30, -205],
  ['boeje-roed', 118, -262],
  ['klokke', 176, -430],
];
const DUCK = { x: -292, z: -552 };

const lane = (from, to, random, count, share) => {
  const dx = to.x - from.x,
    dz = to.z - from.z,
    long = Math.hypot(dx, dz),
    bend = (random() - 0.5) * 26,
    start = share - (count * 4.4) / long / 2;
  return Array.from({ length: count }, (_, i) => {
    const at = start + (i * 4.4) / long,
      off = Math.sin((i / (count - 1)) * Math.PI) * bend * 0.35 + bend * 0.5;
    return { x: from.x + dx * at - (dz / long) * off, z: from.z + dz * at + (dx / long) * off };
  });
};

export const createDrift = ({ ocean, onPick }) => {
  const { scene, places, shore } = ocean,
    slices = poolAfloat('skive', SLICES),
    spots = [],
    things = [],
    flying = [];
  let net = false,
    today = '';
  scene.add(slices.group);

  const add = (kind, model, x, z, extra = {}) => {
    model.group.position.set(x, 0, z);
    scene.add(model.group);
    const thing = { kind, model, x, z, turn: Math.random() * 6, knock: 0, ...extra };
    things.push(thing);
    return thing;
  };
  const remove = thing => {
    scene.remove(thing.model.group);
    things.splice(things.indexOf(thing), 1);
  };

  for (const [id, x, z] of BUOYS) add(id, buildAfloat(id), x, z, { fixed: true, radius: 0.8 });
  add('and', buildAfloat('and'), DUCK.x, DUCK.z);

  const scatter = () => {
    const random = seededFrom(`ost ${sea().trips} ${dayKey()}`),
      at = id => places.get(id),
      lanes = LANES.map(ids => ({ ids, order: random() })).sort((a, b) => a.order - b.order);
    spots.length = 0;
    if (!isDone('fyr')) spots.push(...lane({ x: 0, z: -34 }, at('fyr').dock, random, 7, 0.44));
    for (const { ids } of lanes) {
      if (spots.length > SLICES - 5) break;
      spots.push(...lane(at(ids[0]), at(ids[1]), random, 5, 0.42 + random() * 0.2));
    }
    spots.length = Math.min(SLICES, spots.length);
    spots.forEach((spot, i) => {
      spot.gone = shore.at(spot.x, spot.z) < 3;
      spot.turn = random() * 6;
      slices.hide(i);
    });
    for (const thing of things.filter(item => item.kind === 'hjul')) remove(thing);
    const wheels = [];
    for (let i = 0; i < 2; i++) {
      const spot = openSpot(random, { others: wheels, apart: 220, clear: 30 });
      wheels.push(spot);
      add('hjul', buildAfloat('hjul'), spot.x, spot.z, { gulls: i === 0 });
    }
  };

  const layBottles = visits => {
    today = dayKey();
    for (const thing of things.filter(item => item.kind === 'flaske')) remove(thing);
    const taken = bottlesTaken(today);
    for (const bottle of bottlesFor(today, visits))
      if (!taken.includes(bottle.index))
        add('flaske', buildAfloat('flaske'), bottle.x, bottle.z, { bottle });
  };

  const fly = (model, from, kind) => flying.push({ model, from, kind, age: 0 });

  const carry = dt => {
    const at = ocean.at;
    for (const item of [...flying]) {
      item.age += dt / 0.42;
      const share = Math.min(1, item.age),
        x = item.from.x + (at.x - item.from.x) * share,
        z = item.from.z + (at.z - item.from.z) * share,
        y = item.from.y + (at.y + 1.5 - item.from.y) * share + Math.sin(share * Math.PI) * 2.2;
      if (item.kind === 'skive')
        slices.set(item.model, x, y, z, item.age * 9, 0.5, 1.1 - share * 0.75);
      else {
        item.model.group.position.set(x, y, z);
        item.model.group.scale.setScalar(1 - share * 0.7);
        item.model.group.rotation.y += dt * 9;
      }
      if (share < 1) continue;
      flying.splice(flying.indexOf(item), 1);
      if (item.kind === 'skive') slices.hide(item.model);
      else scene.remove(item.model.group);
    }
  };

  const drift = (thing, time, dt) => {
    const { model } = thing,
      y = ocean.height(thing.x, thing.z),
      slopeX = y - ocean.height(thing.x + 0.6, thing.z),
      slopeZ = ocean.height(thing.x, thing.z + 0.6) - y;
    thing.knock *= Math.exp(-dt / 0.9);
    model.group.position.set(thing.x, y, thing.z);
    model.group.rotation.set(
      slopeZ * 0.8 + Math.sin(time * 5) * thing.knock * 0.5,
      thing.turn + (thing.fixed ? 0 : Math.sin(time * 0.3 + thing.turn) * 0.5),
      slopeX * 0.8 + Math.cos(time * 5) * thing.knock * 0.5,
    );
    model.update?.(time, dt);
  };

  return {
    things,
    spots,
    scatter,
    layBottles,
    setNet(on) {
      net = on;
    },
    wheel: () => things.find(thing => thing.kind === 'hjul' && thing.gulls),
    move(kind, x, z) {
      const thing = things.find(item => item.kind === kind);
      if (thing) Object.assign(thing, { x, z });
      return thing;
    },
    add,
    remove,
    left: () => spots.filter(spot => !spot.gone).length,
    update(dt, time) {
      const at = ocean.at,
        reach = net ? REACH.net : REACH.skive;
      spots.forEach((spot, i) => {
        if (spot.gone) return;
        const away = Math.hypot(spot.x - at.x, spot.z - at.z);
        if (away > SEEN || ocean.view.inWay(spot.x, spot.z)) {
          if (spot.shown) slices.hide(i);
          spot.shown = false;
          return;
        }
        spot.shown = true;
        const y = ocean.height(spot.x, spot.z);
        if (away < reach) {
          spot.gone = true;
          fly(i, { x: spot.x, y, z: spot.z }, 'skive');
          ocean.rings.add(spot.x, spot.z, { size: 1.5 });
          onPick('skive', spot);
          return;
        }
        slices.set(
          i,
          spot.x,
          y + 0.06 + Math.sin(time * 1.7 + i) * 0.03,
          spot.z,
          spot.turn + time * 0.25,
          Math.sin(time * 1.3 + i * 2) * 0.13,
        );
      });
      for (const thing of [...things]) {
        const away = Math.hypot(thing.x - at.x, thing.z - at.z);
        thing.model.group.visible = away < SEEN * 1.7 && !ocean.view.inWay(thing.x, thing.z);
        if (!thing.model.group.visible) continue;
        drift(thing, time, dt);
        if (thing.fixed) {
          if (away < thing.radius + 1.2 && thing.knock < 0.3) {
            thing.knock = 1;
            const push = 1 / Math.max(0.2, away);
            at.x += (at.x - thing.x) * push * 0.3;
            at.z += (at.z - thing.z) * push * 0.3;
            at.speed *= 0.72;
            onPick('boeje', thing);
          }
          continue;
        }
        if (away > (REACH[thing.kind] ?? 0)) continue;
        if (thing.kind === 'and') {
          if (!thing.met) onPick('and', thing);
          thing.met = true;
          continue;
        }
        if (!REACH[thing.kind]) continue;
        if (thing.rest > 0) {
          thing.rest -= dt;
          continue;
        }
        things.splice(things.indexOf(thing), 1);
        fly(thing.model, { x: thing.x, y: thing.model.group.position.y, z: thing.z }, thing.kind);
        ocean.rings.add(thing.x, thing.z, { size: 2.6 });
        onPick(thing.kind, thing);
      }
      carry(dt);
    },
  };
};
