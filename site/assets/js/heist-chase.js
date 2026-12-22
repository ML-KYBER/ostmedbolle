const TICK = 1 / 120;
export const GRACE = 12;
export const COPTER = 1;
export const SURROUND = GRACE + 75;
export const LAST = GRACE + 102;
export const STARS = [0, 4, 8, GRACE, GRACE + 15];
const ARRIVALS = [2, 6, GRACE + 15];
const KEEP = [3.5, 5.7, 7.9];
const NEAREST = 3.05;
const HEEL = 1.2;
const QUEUE = 2.05;
const REACH = 1.55;
const FILL = 1.2;
const DRAIN = 0.5;
const REV = 0.7;
const FAR = 13;
const WALL = 1.3;
const START_SPEED = 0.75;
const RISE = 0.011;
const TOP_SPEED = 1.6;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const toward = (value, goal, step) =>
  value < goal ? Math.min(goal, value + step) : Math.max(goal, value - step);
const ease = (t, from, to) => clamp((t - from) / (to - from), 0, 1);

export function createChase({ low, high, pace, unit, view = [5, 11], still = false }) {
  return {
    low,
    high,
    pace,
    unit,
    view,
    still,
    t: 0,
    rest: 0,
    stars: 0,
    fill: 0,
    near: 0,
    speed: 0,
    last: null,
    hunting: false,
    surrounded: false,
    caught: false,
    cars: [],
    events: [],
  };
}

export function refit(state, next, p) {
  const ratio = next.unit / state.unit;
  for (const car of state.cars) {
    car.x = p + (car.x - state.last) * ratio;
    car.v *= ratio;
  }
  state.speed *= ratio;
  state.last = p;
  Object.assign(state, next);
}

const edge = (state, p, side) => {
  const x = p + side * (state.view[side < 0 ? 0 : 1] + 1.3) * state.unit;
  return side > 0 && x > state.high + state.unit * WALL ? null : x;
};

const arrive = (state, p) => {
  const index = state.cars.length;
  const right = state.cars.filter(car => car.x > p).length;
  const wish = index < 2 ? (index ? 1 : -1) : right > index / 2 ? -1 : 1;
  const at = edge(state, p, wish);
  const side = at === null ? -1 : wish;
  state.cars.push({
    x: at ?? edge(state, p, side),
    v: 0,
    face: -side,
    mode: state.hunting ? 'jagt' : 'foelg',
    wait: 0,
    lost: 0,
    brake: false,
  });
  state.events.push('bil');
};

const follow = (state, car, index, p) => {
  const { unit, pace } = state;
  const side = car.x < p ? -1 : 1;
  const goal = Math.min(p + side * KEEP[index] * unit, state.high + NEAREST * unit);
  const want = clamp(state.speed + (goal - car.x) * 2.4, -pace, pace);
  car.brake = Math.abs(want) < Math.abs(car.v) - unit * 0.6;
  car.v = toward(car.v, want, (car.brake ? 16 : 11) * unit * TICK);
  car.x += car.v * TICK;
  car.face = -side;
  if ((car.x - p) * side < NEAREST * unit) {
    car.x = p + side * NEAREST * unit;
    car.v = state.speed;
  }
  car.x = Math.min(car.x, state.high + NEAREST * unit);
};

const cutOff = (state, car, p) => {
  const ahead = Math.sign(state.speed);
  const gap = (p - car.x) * ahead;
  const running = Math.abs(state.speed) > state.pace * 0.4;
  const guarded = state.cars.some(
    other => other !== car && (other.x - p) * ahead > 0 && other.mode === 'jagt',
  );
  if (!running || guarded || gap < FAR * state.unit) {
    car.lost = 0;
    return false;
  }
  car.lost += TICK;
  const at = car.lost > 0.8 ? edge(state, p, ahead) : null;
  if (at === null) return false;
  car.lost = 0;
  car.x = at;
  car.face = -ahead;
  car.v = car.face * state.pace * 0.4;
  state.events.push('bil');
  return true;
};

const hunt = (state, car, p, airborne) => {
  const { unit, pace, t } = state;
  const hard = ease(t, GRACE, GRACE + 70);
  const top = pace * Math.min(TOP_SPEED, START_SPEED + RISE * (t - GRACE));
  const way = car.x < p ? 1 : -1;
  const brakes = (13 + hard * 17) * unit * TICK;
  car.brake = false;
  if (car.mode === 'klar') {
    car.wait -= TICK;
    car.v = toward(car.v, 0, brakes);
    car.face = way;
    if (car.wait <= 0) car.mode = 'jagt';
  } else if (car.mode === 'vend') {
    car.wait -= TICK;
    if (car.wait <= 0) {
      car.mode = 'jagt';
      car.face = way;
    }
  } else if (car.mode === 'forbi') {
    car.wait -= TICK;
    if (way === car.face) car.mode = 'jagt';
    else if (car.wait <= 0) {
      car.brake = true;
      car.v = toward(car.v, 0, brakes);
      if (car.v === 0) {
        car.mode = 'vend';
        car.wait = 0.42 - hard * 0.26;
      }
    }
  } else if (way !== car.face) {
    car.mode = 'forbi';
    car.wait = airborne ? 0.32 - hard * 0.2 : 0.06;
  } else if (!cutOff(state, car, p)) {
    const oncoming = state.speed * way < -pace * 0.25;
    let goal = p - way * HEEL * unit;
    for (const other of state.cars) {
      const before =
        other !== car &&
        other.face === way &&
        other.mode !== 'forbi' &&
        (other.x - car.x) * way > 0;
      if (before && (goal - other.x) * way > -QUEUE * unit) goal = other.x - way * QUEUE * unit;
    }
    const want = oncoming ? top * 0.85 : (state.speed + (goal - car.x) * 4.5) * way;
    const aim = clamp(want, 0, top);
    const now = car.v * way;
    car.brake = aim < now - unit;
    car.v = toward(now, aim, aim < now ? brakes : (9 + hard * 7) * unit * TICK) * way;
  }
  const wall = Math.max(car.x, state.high + WALL * unit);
  car.x += car.v * TICK;
  if (car.x > wall) {
    car.x = wall;
    car.v = 0;
  }
};

const tick = (state, p, height) => {
  state.t += TICK;
  const { t, unit } = state;
  while (state.stars < STARS.length && t >= STARS[state.stars]) {
    state.stars += 1;
    state.events.push('stjerne');
  }
  if (!state.hunting && t >= GRACE) {
    state.hunting = true;
    state.events.push('alvor');
    state.cars.forEach((car, index) => {
      car.mode = 'klar';
      car.wait = REV + index * 0.35;
    });
  }
  if (state.still) {
    if (state.cars.length < 2 && t >= ARRIVALS[state.cars.length]) arrive(state, p);
    state.cars.forEach((car, index) => {
      const side = index ? 1 : -1;
      car.x = p + side * 1.75 * unit;
      car.face = -side;
    });
    state.caught = state.hunting;
    return;
  }
  if (state.cars.length < ARRIVALS.length && t >= ARRIVALS[state.cars.length]) arrive(state, p);
  const airborne = height > unit * 0.15;
  state.cars.forEach((car, index) =>
    state.hunting ? hunt(state, car, p, airborne) : follow(state, car, index, p),
  );
  state.near = state.cars.filter(
    car => car.mode !== 'foelg' && car.mode !== 'klar' && Math.abs(car.x - p) < REACH * unit,
  ).length;
  if (!state.surrounded && t >= SURROUND) {
    state.surrounded = true;
    state.events.push('omringet');
  }
  const tired = ease(t, GRACE + 20, GRACE + 70);
  if (state.near && !airborne)
    state.fill += (TICK / FILL) * (state.near > 1 ? 1.25 : 1) * (1 + tired * 0.6);
  else if (state.surrounded) state.fill += TICK / (LAST - SURROUND);
  else state.fill -= (TICK / FILL) * DRAIN * (1 - tired * 0.85);
  state.fill = clamp(state.fill, 0, 1);
  if ((state.fill >= 1 && !airborne) || t >= LAST) state.caught = true;
};

export function step(state, dt, { p, height }) {
  if (state.caught) return state;
  const from = state.last ?? p;
  const limit = state.pace * 1.5;
  const speed = dt > 0 ? clamp((p - from) / dt, -limit, limit) : 0;
  let left = state.rest + dt;
  while (left >= TICK && !state.caught) {
    left -= TICK;
    state.speed += (speed - state.speed) * 0.15;
    tick(state, p - (p - from) * clamp(left / dt, 0, 1), height);
  }
  state.rest = left;
  state.last = p;
  return state;
}
