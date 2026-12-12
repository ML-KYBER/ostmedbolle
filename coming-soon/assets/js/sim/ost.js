import { STEP, createRandom } from './core.js';

export const BASE_WIDTH = 200,
  SLICE_HEIGHT = 26;

const RANGE = 120,
  PERFECT_RANGE = 6,
  COLOR_COUNT = 4;

export const INPUTS = { d: 0 };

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
    const topLayer = game.layers[game.layers.length - 1],
      side = game.layers.length % 2 ? -1 : 1;
    game.act = {
      x: side * RANGE,
      w: topLayer.w,
      col: game.layers.length % COLOR_COUNT,
      holes: randomHoles(),
    };
    game.dir = -side;
  };

  const dropSlice = () => {
    if (game.dead || !game.act || game.lock > 0) return;
    game.lock = 0.15;
    const active = game.act,
      topLayer = game.layers[game.layers.length - 1],
      baseY = (game.layers.length - 1) * SLICE_HEIGHT,
      offset = active.x - topLayer.x;
    const left = Math.max(active.x - active.w / 2, topLayer.x - topLayer.w / 2),
      right = Math.min(active.x + active.w / 2, topLayer.x + topLayer.w / 2);
    if (right - left <= 0) {
      game.fall.push({
        ...active,
        y: baseY,
        vy: 0,
        vx: game.dir * 60,
        r: 0,
        vr: game.dir * random.between(1, 2),
        t: 0,
      });
      game.act = null;
      game.dead = 0.001;
      emit('miss', active.x, baseY);
      return;
    }
    let points = 1;
    if (Math.abs(offset) <= PERFECT_RANGE) {
      active.x = topLayer.x;
      game.perf++;
      points = 2;
      if (game.perf >= 3) active.w = Math.min(BASE_WIDTH, active.w + 8);
      emit('perfect', active.x, active.w, baseY, game.perf);
    } else {
      game.perf = 0;
      const cutLeft = offset < 0,
        cutWidth = Math.abs(offset),
        cutX = cutLeft ? left - cutWidth / 2 : right + cutWidth / 2,
        newX = (left + right) / 2;
      game.fall.push({
        x: cutX,
        w: cutWidth,
        y: baseY,
        col: active.col,
        holes: active.holes.map(hole => ({ ...hole, x: hole.x + active.x - cutX })),
        vy: 0,
        vx: (cutLeft ? -1 : 1) * random.between(30, 70),
        r: 0,
        vr: (cutLeft ? -1 : 1) * random.between(1.5, 3),
        t: 0,
      });
      active.holes = active.holes.map(hole => ({ ...hole, x: hole.x + active.x - newX }));
      active.x = newX;
      active.w = right - left;
      emit('cut', cutLeft ? left : right, baseY);
    }
    game.layers.push({ x: active.x, w: active.w, col: active.col, holes: active.holes, sq: 1 });
    game.score += points;
    const count = game.layers.length - 1;
    if (count % 10 === 0) emit('milestone', count);
    game.speed = Math.min(380, 150 + count * 6);
    nextSlice();
  };

  game.input = () => dropSlice();

  game.step = () => {
    const dt = STEP;
    game.lock -= dt;
    if (game.act) {
      const active = game.act;
      active.x += game.dir * game.speed * dt;
      if (active.x > RANGE) {
        active.x = RANGE;
        game.dir = -1;
      } else if (active.x < -RANGE) {
        active.x = -RANGE;
        game.dir = 1;
      }
    }
    for (const layer of game.layers) if (layer.sq) layer.sq = Math.max(0, layer.sq - dt * 6);
    for (const piece of game.fall) {
      piece.t += dt;
      piece.vy -= 1100 * dt;
      piece.y += piece.vy * dt;
      piece.x += piece.vx * dt;
      piece.r += piece.vr * dt;
    }
    game.fall = game.fall.filter(piece => piece.t < 3);
    if (game.dead) {
      game.dead += dt;
      if (game.dead > 1.9 && !game.over) {
        game.over = true;
        emit('end');
      }
    }
  };

  nextSlice();
  return game;
}
