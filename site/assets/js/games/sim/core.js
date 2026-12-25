export const TICKS_PER_SECOND = 240,
  STEP = 1 / TICKS_PER_SECOND,
  SIM_VERSION = 1,
  CHUNK_TICKS = TICKS_PER_SECOND;

export function createRandom(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.between = (min, max) => min + next() * (max - min);
  next.pick = items => items[(next() * items.length) | 0];
  return next;
}

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const PI = 3.141592653589793,
  HALF_PI = PI / 2,
  TAU = PI * 2,
  SINE_TERMS = [1, 2, 3, 4, 5, 6, 7, 8].map(n => {
    let factorial = 1;
    for (let i = 2; i <= 2 * n + 1; i++) factorial *= i;
    return (n % 2 ? -1 : 1) / factorial;
  });

export function sin(x) {
  let r = x - Math.round(x / TAU) * TAU;
  if (r > HALF_PI) r = PI - r;
  else if (r < -HALF_PI) r = -PI - r;
  const r2 = r * r;
  let sum = SINE_TERMS[7];
  for (let i = 6; i >= 0; i--) sum = SINE_TERMS[i] + r2 * sum;
  return r + r * r2 * sum;
}

export const cos = x => sin(x + HALF_PI);

function atan(z) {
  if (z < 0) return -atan(-z);
  if (z > 1) return HALF_PI - atan(1 / z);
  const half = z / (1 + Math.sqrt(1 + z * z)),
    quarter = half / (1 + Math.sqrt(1 + half * half)),
    q2 = quarter * quarter;
  let sum = 0;
  for (let n = 12; n >= 0; n--) sum = (n % 2 ? -1 : 1) / (2 * n + 1) + q2 * sum;
  return 4 * quarter * sum;
}

export function atan2(y, x) {
  if (x > 0) return atan(y / x);
  if (x < 0) return y < 0 ? atan(y / x) - PI : atan(y / x) + PI;
  return y > 0 ? HALF_PI : y < 0 ? -HALF_PI : 0;
}

export const hypot = (x, y) => Math.sqrt(x * x + y * y);

export function decodeEvents(chunks) {
  const events = [];
  let start = 0;
  for (const chunk of chunks) {
    let tick = start;
    for (const event of chunk.ev) {
      tick += event[0];
      if (event[0] < 0 || tick >= chunk.end) throw new Error('event');
      events.push([tick, ...event.slice(1)]);
    }
    if (chunk.end < start) throw new Error('chunk');
    start = chunk.end;
  }
  return { events, end: start };
}

export function applyInput(game, inputs, event) {
  const [, code, ...args] = event;
  if (!Object.hasOwn(inputs, code) || inputs[code] !== args.length) throw new Error('input');
  for (const arg of args)
    if (!Number.isInteger(arg) || Math.abs(arg) > 1e6) throw new Error('input');
  game.input(code, args);
}

export function createRecorder(sim, header, emit) {
  const game = sim.create(header, emit),
    pending = [];
  let tick = 0,
    chunkStart = 0,
    lastEvent = 0,
    events = [];
  return {
    game,
    get tick() {
      return tick;
    },
    queue(code, ...args) {
      const last = pending[pending.length - 1];
      if (code === 'x' && last && last[0] === 'x') last[1] = args[0];
      else pending.push([code, ...args]);
    },
    step() {
      for (const [code, ...args] of pending) {
        applyInput(game, sim.INPUTS, [tick, code, ...args]);
        events.push([tick - lastEvent, code, ...args]);
        lastEvent = tick;
      }
      pending.length = 0;
      game.step();
      tick++;
    },
    due: () => tick - chunkStart >= CHUNK_TICKS,
    take() {
      const chunk = { end: tick, ev: events };
      events = [];
      chunkStart = lastEvent = tick;
      return chunk;
    },
  };
}

export function replay(sim, header, chunks) {
  const { events, end } = decodeEvents(chunks),
    game = sim.create(header);
  let next = 0;
  for (let tick = 0; tick < end; tick++) {
    if (game.over) throw new Error('over');
    while (next < events.length && events[next][0] === tick)
      applyInput(game, sim.INPUTS, events[next++]);
    game.step();
  }
  if (!game.over) throw new Error('unfinished');
  return { score: game.score, end, game };
}
