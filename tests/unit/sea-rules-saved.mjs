import {
  GOALS,
  MISSIONS,
  SIXES,
  bank,
  check,
  distance,
  goal,
  load,
  placeOf,
  same,
  state,
} from '../support/sea-in-node.mjs';

const nearest = (ids, from) =>
  [...ids].sort((a, b) => distance(placeOf(a), from) - distance(placeOf(b), from))[0];

const expected = (has, from) => {
  if (!has('fyr')) return 'fyr';
  const grades = SIXES.filter(id => !has(id));
  if (grades.length) return nearest(grades, from);
  if (!has('seks')) return 'seks';
  return nearest(
    ['sael', 'vrag', 'storm'].filter(id => !has(id)),
    from,
  );
};

const follow = () => {
  const order = [];
  let at = { x: 0, z: 0 };
  for (let i = 0; i < 20; i++) {
    const place = goal.storyGoal(at);
    if (!place) break;
    order.push(place.id);
    state.finishMission(place.id);
    at = place;
  }
  return order;
};

export const goals = () => {
  load();
  const spot = { x: 0, z: 0 };
  same('a new visitor is sent to Fyret', goal.createGoal().current(spot).id, 'fyr');
  state.finishMission('fyr');
  same('an unfound island is only hinted at', goal.createGoal().current(spot).short, GOALS.ost.far);
  load();
  const order = follow();
  same('following the pennant: Fyret first', order[0], 'fyr');
  same('then the three grade islands, nearest first', order.slice(1, 4).sort(), [
    'hvede',
    'ost',
    'smoer',
  ]);
  same('then the fog', order[4], 'seks');
  same('then the rest, until the sea is free', order.length, 8);
  same('free sea goal', goal.createGoal().current(spot).short, GOALS.free.short);
  same('no open missions', goal.openMissions(), []);

  const bad = [];
  for (let mask = 0; mask < 256; mask++) {
    const done = MISSIONS.filter((_, i) => mask & (1 << i));
    load({ done: Object.fromEntries(done.map(id => [id, {}])) });
    const has = id => done.includes(id);
    for (const from of [spot, placeOf('vrag'), placeOf('hvede')]) {
      const want = expected(has, from) ?? 'free',
        now = goal.createGoal().current(from);
      if (now.id !== want) bad.push(`${mask}: ${now.id} for ${want}`);
      if (!now.short || !now.how) bad.push(`${mask}: empty line`);
    }
    if (goal.openMissions().length !== 8 - done.length) bad.push(`${mask}: open list`);
    const rest = follow();
    const grades = SIXES.filter(id => !has(id));
    const stuck = MISSIONS.filter(id => !has(id) && !rest.includes(id));
    if (has('seks') && grades.length) continue;
    if (stuck.length) bad.push(`${mask}: never pointed at ${stuck}`);
  }
  same('all 256 subsets of missions: right goal, no dead end', bad.slice(0, 5), []);
};

export const broken = () => {
  const junk = [
    '',
    'null',
    'true',
    '7',
    '"tekst"',
    '[]',
    '{',
    '{}',
    { done: 'alt', found: 7, owned: {}, wear: null, animals: 'marsvin' },
    { done: { fyr: null, ost: 5 }, told: [null, 3, 'x'.repeat(99), 'ok'], best: { ms: -1 } },
    { wear: { hull: 'croissant' }, owned: ['guld'], trips: -4, bottles: 3, freight: 'ja' },
    { trips: 1e12, best: { ms: 1e12, ghost: {} }, bottles: { day: 'i dag', taken: [9] } },
    { v: 0, found: ['ost'], done: { fyr: true } },
  ];
  for (const saved of junk) {
    const label = JSON.stringify(saved).slice(0, 60);
    try {
      load(saved, 123);
      const now = state.sea();
      state.sixes();
      state.built();
      state.nextGood();
      state.tell('proeve');
      state.castOff();
      check(`broken save ${label}`, now.found.includes('havn') && now.found.includes('fyr'));
      same(`broken save ${label}: cheese kept`, bank.cheeseBank(), 123);
      check(`broken save ${label}: plain boat`, now.wear.hull === 'jolle' && !state.owns('guld'));
    } catch (error) {
      check(`broken save ${label}`, false, error.message);
    }
  }
  const old = load({ done: { fyr: {} }, owned: ['net'] }, 50);
  check('an old short save keeps what is in it', old.isDone('fyr') && old.owns('net'));
  same('and does not pay again', old.finishMission('fyr').cheese, 0);
  const many = load();
  for (let i = 0; i < 400; i++) many.tell(`linje-${i}`);
  many.tell('ost-2027-01-01');
  many.tell('ost-2027-01-02');
  check('what is told stays bounded', many.sea().told.length <= 200, many.sea().told.length);
  check('only the newest daily line is kept', !many.isTold('ost-2027-01-01'));
};
