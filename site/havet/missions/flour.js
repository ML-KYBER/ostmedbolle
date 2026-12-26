import { smooth } from '../../assets/js/core/easing.js';
import { FLOUR, GOALS } from '../game/lines.js';
import { strengthAt } from '../sea/waves.js';
import { buildAfloat } from '../models/afloat/index.js';

const SIZE = 0.75;
const ENOUGH = 4;
const SOGGY = 80;
const BROADSIDE = 0.62;
const GRACE = 4;

export default (voyage, desk) => {
  const { ocean, radio, sound, drift, roller, places } = voyage;
  const { at, boat } = ocean;
  const easy = desk.easy();
  const harbour = places.get('havn');
  const spots = boat.parts.deck;
  const sacks = spots.map((spot, i) => {
    const model = buildAfloat('saek');
    model.group.scale.setScalar(SIZE);
    model.group.visible = false;
    boat.group.add(model.group);
    return { i, spot, model, state: 'coming', age: -0.3 - i * 0.26, slide: 0, side: 1 };
  });
  let load = 0;
  let lost = 0;
  let next = 6.5;
  let passed = 0;
  let warned = false;
  let grace = 0;
  let over = false;
  let ending = null;

  const aboard = () => sacks.filter(sack => sack.state === 'aboard');
  const grip = () => 0.235 + easy * 0.045 + (spots.length - aboard().length) * 0.03;
  const afloat = () => drift.things.filter(thing => thing.kind === 'saek');
  const count = () =>
    sacks.filter(sack => ['aboard', 'coming', 'fished'].includes(sack.state)).length;
  const name = () => {
    const { x, z, heading } = harbour.dock;
    desk.task(GOALS.flour.short(count()), { x, z, heading, how: GOALS.flour.how, to: 'havn' });
  };

  const spill = side => {
    const sack = aboard().sort((a, b) => b.spot.y - a.spot.y || b.i - a.i)[0];
    if (!sack) return;
    sack.state = 'afloat';
    sack.model.group.visible = false;
    load = 0;
    grace = GRACE;
    const { heading } = at;
    const x = at.x + Math.cos(heading) * side * 2.3 + Math.sin(heading) * 1.4;
    const z = at.z - Math.sin(heading) * side * 2.3 + Math.cos(heading) * 1.4;
    const model = buildAfloat('saek');
    model.group.scale.setScalar(SIZE);
    drift.add('saek', model, x, z, { rest: 1.4, wet: 0, sack });
    ocean.rings.add(x, z, { size: 3 });
    sound.play('splash', { size: 0.7 });
    radio.say(FLOUR.lost[Math.min(lost, FLOUR.lost.length - 1)], { urgent: true });
    lost += 1;
    name();
  };

  const onRoller = broadside => {
    if (over || ending) return;
    if (broadside > BROADSIDE + easy * 0.1) spill(at.roll > 0 ? -1 : 1);
    else {
      voyage.crew.jump();
      radio.say(FLOUR.over[passed % FLOUR.over.length]);
      passed += 1;
      desk.progress();
    }
  };

  const again = () => {
    desk.stop();
    voyage.goal.setCourse(places.get('hvede'));
  };

  const giveUp = () => {
    over = true;
    radio.say(FLOUR.gone, { urgent: true });
    desk.fail(again);
  };

  const swingAboard = (sack, dt) => {
    const { spot, model } = sack;
    sack.age += dt / 0.55;
    model.group.visible = sack.age > 0;
    const share = smooth(Math.min(1, Math.max(0, sack.age)));
    const high = sack.state === 'fished' ? 1.2 : 2.4;
    model.group.position.set(
      spot.x - (1 - share) * 3.4,
      spot.y + (1 - share) * 1.1 + Math.sin(share * Math.PI) * high,
      spot.z,
    );
    if (sack.age < 1) return;
    sack.state = 'aboard';
    sound.play('bump');
  };

  const slideOnDeck = (sack, dt) => {
    const { spot, model } = sack;
    const top = aboard().every(other => other.spot.y <= spot.y);
    const shake = top && load > 0.45 ? Math.sin(ocean.time * 23) * 0.03 * load : 0;
    sack.slide += ((top ? load * sack.side * 0.34 : 0) - sack.slide) * Math.min(1, dt * 8);
    model.group.position.set(spot.x + sack.slide + shake, spot.y, spot.z);
    model.group.rotation.z = -sack.slide * 0.8;
  };

  const moveSack = (sack, dt) => {
    if (sack.state === 'coming' || sack.state === 'fished') swingAboard(sack, dt);
    else if (sack.state === 'aboard') slideOnDeck(sack, dt);
  };

  const unload = dt => {
    ending.age += dt;
    const due = Math.floor(ending.age / 0.24);
    if (due > ending.sent) {
      ending.sent = due;
      const sack = aboard().sort((a, b) => b.spot.y - a.spot.y)[0];
      if (sack) {
        sack.state = 'delivered';
        sack.model.group.visible = false;
        sound.play('wheel');
      }
    }
    if (ending.age < ending.count * 0.24 + 0.7) return;
    const perfect = lost === 0 && ending.count === spots.length;
    ending = null;
    voyage.scene(false);
    desk.win({ perfect });
  };

  const strainLoad = dt => {
    grace -= dt;
    const strain = grace > 0 ? 0 : Math.abs(at.roll) - grip();
    sacks.forEach(sack => (sack.side = at.roll > 0 ? -1 : 1));
    const before = load;
    load = Math.max(0, load + (strain > 0 ? strain * 9 : -0.55) * dt);
    if (load > 0.5 && before <= 0.5) sound.play('rope');
    if (load > 1) spill(at.roll > 0 ? -1 : 1);
  };

  const callRoller = dt => {
    if (strengthAt(at.x, at.z) > 0.85 && at.speed > 4 && !roller.live) next -= dt;
    if (next > 0) return;
    next = 7.5 + Math.random() * 3.5 + easy * 3;
    const side = Math.random() < 0.5 ? -1 : 1;
    roller.send({
      from: side * (0.95 + Math.random() * 0.55),
      pace: 8.4 - easy * 0.9,
      onHit: onRoller,
    });
    if (!warned || easy > 0) radio.say(FLOUR.big, { urgent: true });
    warned = true;
    sound.play('ship', { away: 60 });
  };

  const soak = dt => {
    for (const thing of afloat()) {
      thing.wet += dt;
      if (thing.wet <= SOGGY + easy * 40) continue;
      drift.remove(thing);
      thing.sack.state = 'dough';
    }
  };

  name();
  radio.say(FLOUR.how);

  return {
    help: {
      picture: () => voyage.gull.show(harbour.dock),
      line: () => radio.say(FLOUR.how),
    },
    get aboard() {
      return count();
    },
    pick(kind, thing) {
      if (kind !== 'saek') return;
      thing.sack.state = 'fished';
      thing.sack.age = 0.7;
      grace = GRACE;
      sound.play('rope');
      radio.say(FLOUR.back, { urgent: true });
      desk.progress();
      name();
    },
    marks: () => [
      ...afloat().map(({ x, z }) => ({ x, y: 1.6, z, text: FLOUR.sack, kind: 'saek', edge: true })),
      ...(roller.spot
        ? [{ ...roller.spot, y: 2.2, text: FLOUR.bigTag, kind: 'fare', edge: true }]
        : []),
    ],
    arrive(id) {
      if (id !== 'havn') return false;
      if (count() < ENOUGH) {
        radio.say(FLOUR.few, { urgent: true });
        return true;
      }
      ending = { age: 0, count: count(), sent: 0 };
      voyage.scene(true);
      return true;
    },
    update(dt) {
      for (const sack of sacks) moveSack(sack, dt);
      if (ending) {
        unload(dt);
        return;
      }
      if (over || sacks.some(sack => sack.state === 'coming')) return;
      strainLoad(dt);
      callRoller(dt);
      soak(dt);
      if (sacks.filter(sack => sack.state === 'dough').length > spots.length - ENOUGH) giveUp();
    },
    stop() {
      over = true;
      for (const sack of sacks) boat.group.remove(sack.model.group);
      for (const thing of afloat()) drift.remove(thing);
    },
  };
};
