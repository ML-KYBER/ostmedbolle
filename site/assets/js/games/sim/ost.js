import { STEP, createRandom } from './core.js';

export const BASE_WIDTH = 200;
export const SLICE_HEIGHT = 26;

const RANGE = 120;
const PERFECT_RANGE = 6;
const COLOR_COUNT = 4;

export const INPUTS = { d: 0 };

const moveHoles = (holes, from, to) => holes.map(hole => ({ ...hole, x: hole.x + from - to }));

export function create({ seed }, emit = () => {}) {
  const random = createRandom(seed);
  const game = {
    layers: [{ x: 0, w: BASE_WIDTH }],
    act: null,
    dir: 1,
    speed: 150,
    fall: [],
    perf: 0,
    score: 0,
    dead: 0,
    over: false,
    lock: 0,
  };

  const randomHoles = () =>
    [
      [-0.3, random.between(-0.2, 0.15), random.between(3, 5)],
      [random.between(0, 0.12), random.between(-0.1, 0.25), random.between(2.5, 4)],
      [random.between(0.28, 0.36), random.between(-0.25, 0.05), random.between(2, 3.5)],
    ].map(([fracX, fracY, radius]) => ({
      x: fracX * BASE_WIDTH,
      y: fracY * SLICE_HEIGHT,
      r: radius,
    }));

  const nextSlice = () => {
    const topLayer = game.layers[game.layers.length - 1];
    const side = game.layers.length % 2 ? -1 : 1;
    game.act = {
      x: side * RANGE,
      w: topLayer.w,
      col: game.layers.length % COLOR_COUNT,
      holes: randomHoles(),
    };
    game.dir = -side;
  };

  const loseSlice = (slice, y) => {
    game.fall.push({
      ...slice,
      y,
      vy: 0,
      vx: game.dir * 60,
      r: 0,
      vr: game.dir * random.between(1, 2),
      t: 0,
    });
    game.act = null;
    game.dead = 0.001;
    emit('miss', slice.x, y);
  };

  const landPerfectly = (slice, below, y) => {
    slice.x = below.x;
    game.perf++;
    if (game.perf >= 3) slice.w = Math.min(BASE_WIDTH, slice.w + 8);
    emit('perfect', slice.x, slice.w, y, game.perf);
  };

  const cutSlice = (slice, below, y, [left, right]) => {
    game.perf = 0;
    const offset = slice.x - below.x;
    const cutLeft = offset < 0;
    const side = cutLeft ? -1 : 1;
    const width = Math.abs(offset);
    const cutX = cutLeft ? left - width / 2 : right + width / 2;
    const newX = (left + right) / 2;
    game.fall.push({
      x: cutX,
      w: width,
      y,
      col: slice.col,
      holes: moveHoles(slice.holes, slice.x, cutX),
      vy: 0,
      vx: side * random.between(30, 70),
      r: 0,
      vr: side * random.between(1.5, 3),
      t: 0,
    });
    slice.holes = moveHoles(slice.holes, slice.x, newX);
    slice.x = newX;
    slice.w = right - left;
    emit('cut', cutLeft ? left : right, y);
  };

  const dropSlice = () => {
    if (game.dead || !game.act || game.lock > 0) return;
    game.lock = 0.15;
    const slice = game.act;
    const below = game.layers[game.layers.length - 1];
    const y = (game.layers.length - 1) * SLICE_HEIGHT;
    const left = Math.max(slice.x - slice.w / 2, below.x - below.w / 2);
    const right = Math.min(slice.x + slice.w / 2, below.x + below.w / 2);
    if (right - left <= 0) return loseSlice(slice, y);
    const perfect = Math.abs(slice.x - below.x) <= PERFECT_RANGE;
    if (perfect) landPerfectly(slice, below, y);
    else cutSlice(slice, below, y, [left, right]);
    game.layers.push({ x: slice.x, w: slice.w, col: slice.col, holes: slice.holes, sq: 1 });
    game.score += perfect ? 2 : 1;
    const count = game.layers.length - 1;
    if (count % 10 === 0) emit('milestone', count);
    game.speed = Math.min(380, 150 + count * 6);
    nextSlice();
  };

  const slide = slice => {
    slice.x += game.dir * game.speed * STEP;
    if (slice.x > RANGE) {
      slice.x = RANGE;
      game.dir = -1;
    } else if (slice.x < -RANGE) {
      slice.x = -RANGE;
      game.dir = 1;
    }
  };

  /** The lower layers came to rest before the upper ones, so a tall tower costs no more than a low one. */
  const settle = () => {
    for (let i = game.layers.length - 1; game.layers[i].sq; i--)
      game.layers[i].sq = Math.max(0, game.layers[i].sq - STEP * 6);
  };

  const tumble = piece => {
    piece.t += STEP;
    piece.vy -= 1100 * STEP;
    piece.y += piece.vy * STEP;
    piece.x += piece.vx * STEP;
    piece.r += piece.vr * STEP;
  };

  game.input = () => dropSlice();

  game.step = () => {
    game.lock -= STEP;
    if (game.act) slide(game.act);
    settle();
    game.fall.forEach(tumble);
    game.fall = game.fall.filter(piece => piece.t < 3);
    if (!game.dead) return;
    game.dead += STEP;
    if (game.dead > 1.9 && !game.over) {
      game.over = true;
      emit('end');
    }
  };

  nextSlice();
  return game;
}
