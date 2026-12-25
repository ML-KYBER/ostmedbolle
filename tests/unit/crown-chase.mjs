import { GRACE, LAST, STARS, createChase, refit, step } from '../../site/assets/js/heist/chase.js';

let ok = 0;
let fail = 0;
const check = (name, passed, info = '') => {
  if (passed) ok++;
  else {
    fail++;
    console.log('FAIL', name, info);
  }
};

const STREETS = {
  computer: { low: 0, high: 6545, pace: 670, unit: 88, view: [4.9, 11.5], start: 4250, tall: 95 },
  iphone: { low: -47, high: 4645, pace: 485, unit: 60, view: [4, 2.5], start: 3009, tall: 64 },
};
const SKILL = {
  sharp: { lead: 0.12, again: 0.35, delay: 0 },
  good: { lead: 0.16, again: 0.7, delay: 0.1 },
  slow: { lead: 0.2, again: 1.2, delay: 0.18 },
  late: { lead: 0.06, again: 1.5, delay: 0.2 },
};

const turnAtEnds = (me, street) => {
  if (me.p >= street.high - 2) me.way = -1;
  if (me.p <= street.low + 2) me.way = 1;
};
const bots = {
  stand: () => false,
  run: (me, state, street) => {
    turnAtEnds(me, street);
    return false;
  },
  jump: (me, state, street, dt) => {
    turnAtEnds(me, street);
    const { lead, again, delay } = me.skill;
    const gap = car => ((car.x - me.p) * me.way) / street.unit;
    me.cool = Math.max(0, me.cool - dt);
    let wish = state.cars.some(car => {
      const closing = Math.abs(me.v - car.v) / street.unit;
      return gap(car) > 0.2 && gap(car) < 1.5 + closing * lead;
    });
    if (
      state.hunting &&
      !me.air &&
      me.cool <= 0 &&
      state.cars.some(car => gap(car) <= 0 && gap(car) > -2.1 && car.face === me.way)
    ) {
      me.way = -me.way;
      me.cool = again;
      wish = true;
    }
    if (!wish) {
      me.wait = delay;
      return false;
    }
    me.wait -= dt;
    return me.wait <= 0;
  },
};

const play = (bot, street, { fps = 60, skill = SKILL.good, speed = 1, start, watch } = {}) => {
  const state = createChase(street);
  const dt = 1 / fps;
  const me = {
    p: start ?? street.start,
    v: 0,
    h: 0,
    up: 0,
    air: false,
    way: bot === 'stand' ? 0 : 1,
    cool: 0,
    wait: skill.delay,
    skill,
  };
  let nearest = Infinity;
  while (!state.caught && state.t < 200) {
    const hop = bots[bot](me, state, street, dt);
    const goal = me.way * street.pace * speed;
    const grip = (street.pace / 0.22) * (me.v && Math.sign(goal) !== Math.sign(me.v) ? 3 : 1) * dt;
    me.v = me.v < goal ? Math.min(goal, me.v + grip) : Math.max(goal, me.v - grip);
    me.p = Math.min(street.high, Math.max(street.low, me.p + me.v * dt));
    if (hop && !me.air) {
      me.air = true;
      me.up = street.tall * 7.2;
    }
    if (me.air) {
      const soft = Math.abs(me.up) < street.tall * 1.1 ? 0.5 : 1;
      me.up -= street.tall * 28 * soft * (me.up < 0 ? 1.3 : 1) * dt;
      me.h += me.up * dt;
      if (me.h <= 0) {
        me.h = 0;
        me.air = false;
      }
    }
    step(state, dt, { p: me.p, height: me.h });
    if (state.t < GRACE)
      for (const car of state.cars)
        nearest = Math.min(nearest, Math.abs(car.x - me.p) / street.unit);
    watch?.(state, me);
  }
  return { time: state.t, nearest, height: me.h, state };
};

for (const [name, street] of Object.entries(STREETS)) {
  for (const start of [street.low, street.start, street.high]) {
    const stood = play('stand', street, { start });
    check(
      `${name} standing at ${start} ends ${GRACE + 2} to ${GRACE + 10} s`,
      stood.time >= GRACE + 2 && stood.time <= GRACE + 10,
      stood.time.toFixed(2),
    );
    check(
      `${name} standing at ${start}: no car closer than three widths before ${GRACE} s`,
      stood.nearest >= 3,
      stood.nearest,
    );
  }
  for (const speed of [1, 0.85, 0.7]) {
    const ran = play('run', street, { speed });
    check(
      `${name} running at ${speed} beats standing`,
      ran.time > GRACE + 8 && ran.time < LAST - 20,
      ran.time.toFixed(2),
    );
    check(`${name} running at ${speed}: distance kept`, ran.nearest >= 3, ran.nearest);
    for (const [kind, skill] of Object.entries(SKILL)) {
      const jumped = play('jump', street, { skill, speed });
      const floor = kind === 'sharp' || kind === 'good' ? 60 : 50;
      check(
        `${name} jumping ${kind} at ${speed} lasts ${floor} s to ${LAST} s`,
        jumped.time >= floor && jumped.time <= LAST,
        jumped.time.toFixed(2),
      );
      check(`${name} jumping ${kind} at ${speed}: distance kept`, jumped.nearest >= 3);
      check(
        `${name} jumping ${kind} at ${speed}: caught on the ground`,
        jumped.height < street.unit * 0.15 || jumped.time >= LAST,
        jumped.height,
      );
    }
  }
  const slow = play('stand', street, { fps: 60 });
  const fast = play('stand', street, { fps: 120 });
  check(
    `${name} standing: 60 and 120 frames agree`,
    Math.abs(slow.time - fast.time) <= 0.1,
    `${slow.time} ${fast.time}`,
  );
  for (const hops of [false, true]) {
    const paced = fps => {
      const state = createChase(street);
      const length = street.high - street.low;
      const lap = length / (street.pace * 0.9);
      for (let n = 1; !state.caught && n < fps * 200; n++) {
        const t = n / fps;
        const turn = (t / lap + (street.start - street.low) / length) % 2;
        const hop = hops ? (t % 1.4) / 0.55 : 1;
        step(state, 1 / fps, {
          p: street.low + length * (turn > 1 ? 2 - turn : turn),
          height: hop < 1 ? 4 * hop * (1 - hop) * street.tall : 0,
        });
      }
      return state.t;
    };
    const [a, b] = [paced(60), paced(120)];
    check(
      `${name} the same walk${hops ? ' with hops' : ''} ends alike at 60 and 120 frames`,
      Math.abs(a - b) <= 0.1,
      `${a} ${b}`,
    );
  }

  const stars = [];
  let most = 0;
  let inside = true;
  const full = play('jump', street, {
    skill: SKILL.sharp,
    watch: state => {
      for (const event of state.events.splice(0)) if (event === 'stjerne') stars.push(state.t);
      most = Math.max(most, state.cars.length);
      inside &&= state.cars.every(car => car.x < street.high + street.unit * 3.2);
    },
  });
  check(
    `${name} stars at ${STARS.join(', ')} s`,
    STARS.join() === '0,4,8,12,27' &&
      STARS.every((at, n) => Math.abs(stars[n] - at) < 0.06) &&
      stars.length === 5,
    stars,
  );
  check(`${name} three cars at most`, most === 3, most);
  check(`${name} cars stay out of the cave`, inside);
  check(
    `${name} nothing moves after the arrest`,
    (() => {
      const before = full.state.t;
      step(full.state, 1, { p: street.start, height: 0 });
      return full.state.t === before;
    })(),
  );

  const always = createChase(street);
  while (!always.caught && always.t < 200) step(always, 1 / 60, { p: street.start, height: 99 });
  check(
    `${name} nobody lasts longer than ${LAST} s, not even in the air`,
    always.t <= LAST + 0.05 && LAST <= 150,
    always.t,
  );

  const turned = createChase(street);
  for (let n = 0; n < 60 * 20; n++) step(turned, 1 / 60, { p: street.start, height: 0 });
  const other = STREETS[name === 'iphone' ? 'computer' : 'iphone'];
  const gaps = turned.cars.map(car => (car.x - street.start) / street.unit);
  refit(turned, other, other.start);
  check(
    `${name} turned: cars keep their distance in walker widths`,
    turned.cars.every((car, n) => Math.abs((car.x - other.start) / other.unit - gaps[n]) < 0.001),
  );

  const calm = createChase({ ...street, still: true });
  while (!calm.caught && calm.t < 60) step(calm, 1 / 60, { p: street.start, height: 0 });
  check(`${name} reduced motion ends at ${GRACE} s`, Math.abs(calm.t - GRACE) < 0.05, calm.t);
  check(`${name} reduced motion has two cars`, calm.cars.length === 2);
}

for (const [name, street] of Object.entries(STREETS)) {
  const times = [
    play('stand', street).time,
    play('run', street).time,
    play('jump', street, { skill: SKILL.good }).time,
  ].map(t => t.toFixed(1));
  console.log(`  ${name}: standing ${times[0]} s, running ${times[1]} s, jumping ${times[2]} s`);
}
console.log(`heist_logic: ok ${ok}, fail ${fail}`);
process.exit(fail ? 1 : 0);
