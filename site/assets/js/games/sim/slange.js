import { STEP, clamp, createRandom } from './core.js';

export const DIRECTIONS = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

export const INPUTS = { t: 1 };

export function create({ seed, w, h, top }, emit = () => {}) {
  const random = createRandom(seed),
    areaWidth = clamp(w, 300, 4000) - 24,
    areaHeight = clamp(h, 300, 4000) - clamp(top, 0, 400) - 28,
    cellGuess = clamp(Math.min(areaWidth, areaHeight) / 12, 24, 40);
  const game = {
    cols: clamp(Math.floor(areaWidth / cellGuess), 10, 22),
    rows: clamp(Math.floor(areaHeight / cellGuess), 10, 24),
    dir: DIRECTIONS[3],
    queue: [],
    rocks: [],
    food: null,
    gold: null,
    grow: 0,
    eaten: 0,
    score: 0,
    speed: 6,
    acc: 0,
    go: false,
    dead: 0,
    over: false,
    shake: 0,
    t: 0,
  };

  const randomFreeCell = (minDistance, avoidAhead) => {
    const taken = new Set(),
      head = game.body[0],
      free = [];
    for (const part of [...game.body, ...game.rocks, game.food, game.gold])
      if (part) taken.add(part.x + part.y * game.cols);
    for (let i = 0; i < game.cols * game.rows; i++) {
      if (taken.has(i)) continue;
      const x = i % game.cols,
        y = (i / game.cols) | 0;
      if (Math.abs(x - head.x) + Math.abs(y - head.y) <= minDistance) continue;
      if (
        avoidAhead &&
        ((game.dir[0] && y === head.y && (x - head.x) * game.dir[0] > 0) ||
          (game.dir[1] && x === head.x && (y - head.y) * game.dir[1] > 0))
      )
        continue;
      free.push({ x, y, t: 0 });
    }
    return free.length ? free[(random() * free.length) | 0] : null;
  };

  const turn = dir => {
    if (game.dead) return;
    if (!game.go) {
      const head = game.body[0],
        neck = game.body[1];
      if (head.x + dir[0] === neck.x && head.y + dir[1] === neck.y) {
        game.body.reverse();
        game.prev = game.body.map(part => ({ ...part }));
      }
      game.dir = dir;
      game.go = true;
      game.acc = 0;
      return;
    }
    const lastDir = game.queue.length ? game.queue[game.queue.length - 1] : game.dir;
    if (
      (dir[0] === -lastDir[0] && dir[1] === -lastDir[1]) ||
      (dir[0] === lastDir[0] && dir[1] === lastDir[1])
    )
      return;
    if (game.queue.length < 3) game.queue.push(dir);
  };

  const die = () => {
    game.dead = 0.001;
    game.shake = 1;
    emit('die', game.body[0]);
  };

  const eat = golden => {
    const item = golden ? game.gold : game.food;
    game.eaten++;
    game.score += golden ? 5 : 1;
    game.grow += golden ? 2 : 1;
    game.speed = Math.min(13, 6 + game.eaten * 0.2);
    emit('eat', item, golden);
    if (golden) {
      game.gold = null;
      return;
    }
    if (game.eaten >= 5 && game.eaten % 4 === 1 && game.rocks.length < game.max) {
      const rock = randomFreeCell(3, true);
      if (rock) game.rocks.push(rock);
    }
    if (!game.gold && game.eaten >= 3 && random() < 0.2) {
      game.gold = randomFreeCell(3, false);
      if (game.gold) game.gold.life = 7;
    }
    game.food = randomFreeCell(1, false);
    if (!game.food) {
      game.dead = 0.001;
      emit('full');
    }
  };

  const tick = () => {
    if (game.queue.length) game.dir = game.queue.shift();
    const head = game.body[0],
      next = { x: head.x + game.dir[0], y: head.y + game.dir[1] };
    game.prev = game.body.map(part => ({ ...part }));
    const tail = game.grow === 0 ? game.body.length - 1 : -1;
    if (
      next.x < 0 ||
      next.y < 0 ||
      next.x >= game.cols ||
      next.y >= game.rows ||
      game.body.some((part, i) => i !== tail && part.x === next.x && part.y === next.y) ||
      game.rocks.some(part => part.x === next.x && part.y === next.y)
    )
      return die();
    game.body.unshift(next);
    if (game.grow > 0) game.grow--;
    else game.body.pop();
    if (game.food && next.x === game.food.x && next.y === game.food.y) eat(false);
    else if (game.gold && next.x === game.gold.x && next.y === game.gold.y) eat(true);
  };

  game.input = (code, [index]) => {
    if (index < 0 || index > 3) throw new Error('input');
    turn(DIRECTIONS[index]);
  };

  game.step = () => {
    const dt = STEP;
    game.t += dt;
    game.shake = Math.max(0, game.shake - dt * 2.5);
    if (game.food) game.food.t += dt;
    for (const rock of game.rocks) rock.t += dt;
    if (game.gold) {
      game.gold.t += dt;
      game.gold.life -= dt;
      if (game.gold.life <= 0) {
        emit('goldGone', game.gold);
        game.gold = null;
      }
    }
    if (game.dead) {
      game.dead += dt;
      if (game.dead > 0.9 && !game.over) {
        game.over = true;
        emit('end');
      }
      return;
    }
    if (!game.go) return;
    game.acc += dt;
    while (game.acc >= 1 / game.speed && !game.dead) {
      game.acc -= 1 / game.speed;
      tick();
    }
  };

  const headX = game.cols >> 1,
    headY = game.rows >> 1;
  game.body = [
    { x: headX, y: headY },
    { x: headX - 1, y: headY },
    { x: headX - 2, y: headY },
  ];
  game.prev = game.body.map(part => ({ ...part }));
  game.max = Math.floor((game.cols * game.rows) / 45);
  game.food = randomFreeCell(2, false);
  return game;
}
