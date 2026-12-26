import { clamp } from '../core/numbers.js';

const TICK = 1 / 120;
export const GRACE = 12;
export const COPTER = 1;
const SURROUND = GRACE + 75;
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

const toward = (value, goal, most) =>
  value < goal ? Math.min(goal, value + most) : Math.max(goal, value - most);

const ease = (time, from, to) => clamp((time - from) / (to - from), 0, 1);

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

export function refit(state, next, runner) {
  const ratio = next.unit / state.unit;
  for (const car of state.cars) {
    car.x = runner + (car.x - state.last) * ratio;
    car.v *= ratio;
  }
  state.speed *= ratio;
  state.last = runner;
  Object.assign(state, next);
}

const edge = (state, runner, side) => {
  const x = runner + side * (state.view[side < 0 ? 0 : 1] + 1.3) * state.unit;
  return side > 0 && x > state.high + state.unit * WALL ? null : x;
};

const emptierSide = (cars, runner) => {
  if (!cars.length) return -1;
  if (cars.length === 1) return 1;
  const right = cars.filter(car => car.x > runner).length;
  return right > cars.length / 2 ? -1 : 1;
};

const arrive = (state, runner) => {
  const wish = emptierSide(state.cars, runner);
  const at = edge(state, runner, wish);
  const side = at === null ? -1 : wish;
  state.cars.push({
    x: at ?? edge(state, runner, side),
    v: 0,
    face: -side,
    mode: state.hunting ? 'chase' : 'follow',
    wait: 0,
    lost: 0,
    brake: false,
  });
  state.events.push('car');
};

const follow = (state, car, index, runner) => {
  const { unit, pace } = state;
  const side = car.x < runner ? -1 : 1;
  const goal = Math.min(runner + side * KEEP[index] * unit, state.high + NEAREST * unit);
  const want = clamp(state.speed + (goal - car.x) * 2.4, -pace, pace);
  car.brake = Math.abs(want) < Math.abs(car.v) - unit * 0.6;
  car.v = toward(car.v, want, (car.brake ? 16 : 11) * unit * TICK);
  car.x += car.v * TICK;
  car.face = -side;
  if ((car.x - runner) * side < NEAREST * unit) {
    car.x = runner + side * NEAREST * unit;
    car.v = state.speed;
  }
  car.x = Math.min(car.x, state.high + NEAREST * unit);
};

const cutOff = (state, car, runner) => {
  const ahead = Math.sign(state.speed);
  const gap = (runner - car.x) * ahead;
  const running = Math.abs(state.speed) > state.pace * 0.4;
  const guarded = state.cars.some(
    other => other !== car && (other.x - runner) * ahead > 0 && other.mode === 'chase',
  );
  if (!running || guarded || gap < FAR * state.unit) {
    car.lost = 0;
    return false;
  }
  car.lost += TICK;
  const at = car.lost > 0.8 ? edge(state, runner, ahead) : null;
  if (at === null) return false;
  car.lost = 0;
  car.x = at;
  car.face = -ahead;
  car.v = car.face * state.pace * 0.4;
  state.events.push('car');
  return true;
};

const revUp = (car, way, brakes) => {
  car.wait -= TICK;
  car.v = toward(car.v, 0, brakes);
  car.face = way;
  if (car.wait <= 0) car.mode = 'chase';
};

const turnRound = (car, way) => {
  car.wait -= TICK;
  if (car.wait > 0) return;
  car.mode = 'chase';
  car.face = way;
};

const drivePast = (car, way, brakes, hard) => {
  car.wait -= TICK;
  if (way === car.face) {
    car.mode = 'chase';
    return;
  }
  if (car.wait > 0) return;
  car.brake = true;
  car.v = toward(car.v, 0, brakes);
  if (car.v !== 0) return;
  car.mode = 'turn';
  car.wait = 0.42 - hard * 0.26;
};

const placeInQueue = (state, car, runner, way) => {
  const { cars, unit } = state;
  let goal = runner - way * HEEL * unit;
  for (const other of cars) {
    const before =
      other !== car && other.face === way && other.mode !== 'past' && (other.x - car.x) * way > 0;
    if (before && (goal - other.x) * way > -QUEUE * unit) goal = other.x - way * QUEUE * unit;
  }
  return goal;
};

const runDown = (state, car, runner, way, brakes, hard) => {
  const { unit, pace, speed, t } = state;
  const top = pace * Math.min(TOP_SPEED, START_SPEED + RISE * (t - GRACE));
  const oncoming = speed * way < -pace * 0.25;
  const goal = placeInQueue(state, car, runner, way);
  const want = oncoming ? top * 0.85 : (speed + (goal - car.x) * 4.5) * way;
  const aim = clamp(want, 0, top);
  const now = car.v * way;
  car.brake = aim < now - unit;
  car.v = toward(now, aim, aim < now ? brakes : (9 + hard * 7) * unit * TICK) * way;
};

const drive = (state, car) => {
  const wall = Math.max(car.x, state.high + WALL * state.unit);
  car.x += car.v * TICK;
  if (car.x <= wall) return;
  car.x = wall;
  car.v = 0;
};

const hunt = (state, car, runner, airborne) => {
  const hard = ease(state.t, GRACE, GRACE + 70);
  const way = car.x < runner ? 1 : -1;
  const brakes = (13 + hard * 17) * state.unit * TICK;
  car.brake = false;
  if (car.mode === 'ready') revUp(car, way, brakes);
  else if (car.mode === 'turn') turnRound(car, way);
  else if (car.mode === 'past') drivePast(car, way, brakes, hard);
  else if (way !== car.face) {
    car.mode = 'past';
    car.wait = airborne ? 0.32 - hard * 0.2 : 0.06;
  } else if (!cutOff(state, car, runner)) runDown(state, car, runner, way, brakes, hard);
  drive(state, car);
};

const raiseStars = state => {
  while (state.stars < STARS.length && state.t >= STARS[state.stars]) {
    state.stars += 1;
    state.events.push('star');
  }
};

const startHunt = state => {
  if (state.hunting || state.t < GRACE) return;
  state.hunting = true;
  state.events.push('serious');
  state.cars.forEach((car, index) => {
    car.mode = 'ready';
    car.wait = REV + index * 0.35;
  });
};

const callCar = (state, runner, most) => {
  const { cars, t } = state;
  if (cars.length < most && t >= ARRIVALS[cars.length]) arrive(state, runner);
};

const standStill = (state, runner) => {
  callCar(state, runner, 2);
  state.cars.forEach((car, index) => {
    const side = index ? 1 : -1;
    car.x = runner + side * 1.75 * state.unit;
    car.face = -side;
  });
  state.caught = state.hunting;
};

const closeIn = (state, airborne) => {
  const tired = ease(state.t, GRACE + 20, GRACE + 70);
  if (state.near && !airborne)
    state.fill += (TICK / FILL) * (state.near > 1 ? 1.25 : 1) * (1 + tired * 0.6);
  else if (state.surrounded) state.fill += TICK / (LAST - SURROUND);
  else state.fill -= (TICK / FILL) * DRAIN * (1 - tired * 0.85);
  state.fill = clamp(state.fill, 0, 1);
  if ((state.fill >= 1 && !airborne) || state.t >= LAST) state.caught = true;
};

const tick = (state, runner, height) => {
  state.t += TICK;
  raiseStars(state);
  startHunt(state);
  if (state.still) {
    standStill(state, runner);
    return;
  }
  callCar(state, runner, ARRIVALS.length);
  const airborne = height > state.unit * 0.15;
  state.cars.forEach((car, index) =>
    state.hunting ? hunt(state, car, runner, airborne) : follow(state, car, index, runner),
  );
  const isNear = car =>
    car.mode !== 'follow' && car.mode !== 'ready' && Math.abs(car.x - runner) < REACH * state.unit;
  state.near = state.cars.filter(isNear).length;
  if (!state.surrounded && state.t >= SURROUND) {
    state.surrounded = true;
    state.events.push('surrounded');
  }
  closeIn(state, airborne);
};

export function step(state, dt, { p: runner, height }) {
  if (state.caught) return state;
  const from = state.last ?? runner;
  const limit = state.pace * 1.5;
  const speed = dt > 0 ? clamp((runner - from) / dt, -limit, limit) : 0;
  let left = state.rest + dt;
  while (left >= TICK && !state.caught) {
    left -= TICK;
    state.speed += (speed - state.speed) * 0.15;
    tick(state, runner - (runner - from) * clamp(left / dt, 0, 1), height);
  }
  state.rest = left;
  state.last = runner;
  return state;
}
