import { STEP, clamp, createRandom } from './core.js';

export const DIRECTIONS = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

export const INPUTS = { t: 1 };

const isAt = (spot, other) => spot.x === other.x && spot.y === other.y;
const copyOf = body => body.map(part => ({ ...part }));

const newGame = (w, h, top) => {
  const width = clamp(w, 300, 4000) - 24;
  const height = clamp(h, 300, 4000) - clamp(top, 0, 400) - 28;
  const cell = clamp(Math.min(width, height) / 12, 24, 40);
  return {
    cols: clamp(Math.floor(width / cell), 10, 22),
    rows: clamp(Math.floor(height / cell), 10, 24),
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
};

export function create({ seed, w, h, top }, emit = () => {}) {
  const random = createRandom(seed);
  const game = newGame(w, h, top);

  const isAhead = (x, y, head) =>
    (game.dir[0] && y === head.y && (x - head.x) * game.dir[0] > 0) ||
    (game.dir[1] && x === head.x && (y - head.y) * game.dir[1] > 0);

  const randomFreeCell = (minDistance, avoidAhead) => {
    const taken = new Set();
    const head = game.body[0];
    const free = [];
    for (const part of [...game.body, ...game.rocks, game.food, game.gold])
      if (part) taken.add(part.x + part.y * game.cols);
    for (let i = 0; i < game.cols * game.rows; i++) {
      if (taken.has(i)) continue;
      const x = i % game.cols;
      const y = (i / game.cols) | 0;
      if (Math.abs(x - head.x) + Math.abs(y - head.y) <= minDistance) continue;
      if (avoidAhead && isAhead(x, y, head)) continue;
      free.push({ x, y, t: 0 });
    }
    return free.length ? free[(random() * free.length) | 0] : null;
  };

  const setOff = dir => {
    const [head, neck] = game.body;
    if (head.x + dir[0] === neck.x && head.y + dir[1] === neck.y) {
      game.body.reverse();
      game.prev = copyOf(game.body);
    }
    game.dir = dir;
    game.go = true;
    game.acc = 0;
  };

  const turn = dir => {
    if (game.dead) return;
    if (!game.go) return setOff(dir);
    const last = game.queue.length ? game.queue[game.queue.length - 1] : game.dir;
    const back = dir[0] === -last[0] && dir[1] === -last[1];
    const onward = dir[0] === last[0] && dir[1] === last[1];
    if (!back && !onward && game.queue.length < 3) game.queue.push(dir);
  };

  const die = () => {
    game.dead = 0.001;
    game.shake = 1;
    emit('die', game.body[0]);
  };

  const eatGold = () => {
    emit('eat', game.gold, true);
    game.gold = null;
  };

  const eatFood = () => {
    emit('eat', game.food, false);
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

  const eat = golden => {
    game.eaten++;
    game.score += golden ? 5 : 1;
    game.grow += golden ? 2 : 1;
    game.speed = Math.min(13, 6 + game.eaten * 0.2);
    if (golden) eatGold();
    else eatFood();
  };

  const bumps = next => {
    if (next.x < 0 || next.y < 0 || next.x >= game.cols || next.y >= game.rows) return true;
    const tail = game.grow === 0 ? game.body.length - 1 : -1;
    return (
      game.body.some((part, i) => i !== tail && isAt(part, next)) ||
      game.rocks.some(rock => isAt(rock, next))
    );
  };

  const advance = () => {
    if (game.queue.length) game.dir = game.queue.shift();
    const head = game.body[0];
    const next = { x: head.x + game.dir[0], y: head.y + game.dir[1] };
    game.prev = copyOf(game.body);
    if (bumps(next)) return die();
    game.body.unshift(next);
    if (game.grow > 0) game.grow--;
    else game.body.pop();
    if (game.food && isAt(game.food, next)) eat(false);
    else if (game.gold && isAt(game.gold, next)) eat(true);
  };

  const age = () => {
    game.t += STEP;
    game.shake = Math.max(0, game.shake - STEP * 2.5);
    if (game.food) game.food.t += STEP;
    for (const rock of game.rocks) rock.t += STEP;
    if (!game.gold) return;
    game.gold.t += STEP;
    game.gold.life -= STEP;
    if (game.gold.life > 0) return;
    emit('goldGone', game.gold);
    game.gold = null;
  };

  game.input = (code, [index]) => {
    if (index < 0 || index > 3) throw new Error('input');
    turn(DIRECTIONS[index]);
  };

  game.step = () => {
    age();
    if (game.dead) {
      game.dead += STEP;
      if (game.dead > 0.9 && !game.over) {
        game.over = true;
        emit('end');
      }
      return;
    }
    if (!game.go) return;
    game.acc += STEP;
    while (game.acc >= 1 / game.speed && !game.dead) {
      game.acc -= 1 / game.speed;
      advance();
    }
  };

  const headX = game.cols >> 1;
  const headY = game.rows >> 1;
  game.body = [
    { x: headX, y: headY },
    { x: headX - 1, y: headY },
    { x: headX - 2, y: headY },
  ];
  game.prev = copyOf(game.body);
  game.max = Math.floor((game.cols * game.rows) / 45);
  game.food = randomFreeCell(2, false);
  return game;
}
