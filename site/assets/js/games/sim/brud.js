import { BRICK_KINDS, STEEL, layBricks } from './brud-levels.js';
import { STEP, atan2, clamp, cos, createRandom, hypot, sin } from './core.js';

export const BALL_RADIUS = 9;

const POWER_UPS = ['wide', 'wide', 'three', 'three', 'slow', 'slow', 'life'];
const MOST_BALLS = 6;
const POWER_UP_RADIUS = 14;
const FLATTEST = 0.28;

export const INPUTS = { x: 1, d: 1, l: 0, k: 2, u: 0 };

const fieldSize = (w, h, top) => ((w - 16) / (h - top - 22) > 1.15 ? [600, 420] : [400, 600]);

const bounceOffWalls = (ball, width) => {
  if (ball.x < BALL_RADIUS) {
    ball.x = BALL_RADIUS;
    ball.vx = Math.abs(ball.vx);
  } else if (ball.x > width - BALL_RADIUS) {
    ball.x = width - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx);
  }
  if (ball.y < BALL_RADIUS) {
    ball.y = BALL_RADIUS;
    ball.vy = Math.abs(ball.vy);
  }
};

const bounceOffBrick = (ball, brick) => {
  const nearX = clamp(ball.x, brick.x, brick.x + brick.w);
  const nearY = clamp(ball.y, brick.y, brick.y + brick.h);
  const dx = ball.x - nearX;
  const dy = ball.y - nearY;
  if (dx * dx + dy * dy > BALL_RADIUS * BALL_RADIUS) return false;
  if (!dx && !dy) ball.vy = -ball.vy;
  else if (Math.abs(dx) > Math.abs(dy)) {
    ball.vx = dx > 0 ? Math.abs(ball.vx) : -Math.abs(ball.vx);
    ball.x = nearX + Math.sign(dx) * BALL_RADIUS;
  } else {
    ball.vy = dy > 0 ? Math.abs(ball.vy) : -Math.abs(ball.vy);
    ball.y = nearY + Math.sign(dy) * BALL_RADIUS;
  }
  return true;
};

const keepSpeed = (ball, speed) => {
  const now = hypot(ball.vx, ball.vy) || 1;
  ball.vx *= speed / now;
  ball.vy *= speed / now;
  if (Math.abs(ball.vy) >= speed * FLATTEST) return;
  ball.vy = (ball.vy < 0 ? -1 : 1) * speed * FLATTEST;
  ball.vx = (ball.vx < 0 ? -1 : 1) * Math.sqrt(speed * speed - ball.vy * ball.vy);
};

const newBall = (x, y, face) => ({ x, y, vx: 0, vy: 0, stuck: true, spin: 0, s: face });

const newGame = (width, height) => ({
  fw: width,
  fh: height,
  py: height - 40,
  pw: (76 * width) / 400,
  lv: 0,
  lives: 3,
  score: 0,
  pad: { x: width / 2, w: (76 * width) / 400, bump: 0 },
  balls: [],
  bricks: [],
  pows: [],
  hits: 0,
  chain: 0,
  wide: 0,
  slow: 0,
  wait: 0,
  dead: 0,
  over: false,
  t: 0,
  base: 300,
  left: 0,
});

export function create({ seed, w, h, top }, emit = () => {}) {
  const random = createRandom(seed);
  const keys = [0, 0, 0, 0];
  const game = newGame(...fieldSize(w, h, top));
  const pad = game.pad;

  const ballSpeed = () =>
    game.base * (game.slow > 0 ? 0.7 : 1) * (1 + Math.min(0.35, game.hits * 0.012));

  const clampPad = x => clamp(x, pad.w / 2 + 4, game.fw - pad.w / 2 - 4);

  const restOnPad = ball => {
    ball.x = pad.x;
    ball.y = game.py - 6 - BALL_RADIUS;
  };

  const shoot = (ball, angle, speed) => {
    ball.vx = sin(angle) * speed;
    ball.vy = -cos(angle) * speed;
  };

  const randomFace = () => random.between(0, 6) | 0;

  const resetBalls = () => {
    game.balls = [newBall(pad.x, game.py - 6 - BALL_RADIUS, randomFace())];
    game.wide = 0;
    game.slow = 0;
    game.pows = [];
    game.chain = 0;
  };

  const buildLevel = () => {
    game.bricks = layBricks(game.lv, game.fw);
    game.left = game.bricks.filter(brick => brick.t !== STEEL).length;
    game.base = (Math.min(520, 300 + game.lv * 28) * game.fh) / 600;
    game.hits = 0;
    resetBalls();
    if (game.lv) emit('level', game.lv);
  };

  const launch = () => {
    if (game.dead || game.wait > 0) return;
    for (const ball of game.balls) {
      if (!ball.stuck) continue;
      shoot(ball, random.between(-0.35, 0.35), ballSpeed());
      ball.stuck = false;
      emit('launch');
    }
  };

  const splitBall = () => {
    const source = game.balls.find(ball => !ball.stuck) || game.balls[0];
    for (const spread of [-0.45, 0.45]) {
      if (game.balls.length >= MOST_BALLS) break;
      const speed = hypot(source.vx, source.vy) || ballSpeed();
      const angle = atan2(source.vx, -source.vy) + spread;
      const ball = newBall(source.x, source.y, randomFace());
      shoot(ball, angle, speed);
      ball.stuck = source.stuck;
      game.balls.push(ball);
    }
  };

  const grantPowerUp = (type, x) => {
    if (type === 'wide') game.wide = 12;
    else if (type === 'slow') game.slow = 10;
    else if (type === 'life') game.lives = Math.min(5, game.lives + 1);
    else splitBall();
    emit('power', type, x, game.lives);
  };

  const levelCleared = () => {
    const bonus = 100 * (game.lv + 1);
    game.score += bonus;
    game.wait = 1.5;
    emit('cleared', bonus);
  };

  const hitBrick = brick => {
    brick.hit = 1;
    if (brick.t === STEEL) {
      emit('steel');
      return;
    }
    brick.hp--;
    game.chain++;
    const points = BRICK_KINDS[brick.t].pts + Math.min(20, (game.chain - 1) * 2);
    game.score += points;
    if (brick.hp > 0) {
      emit('crack', brick);
      return;
    }
    brick.dead = true;
    game.left--;
    emit('smash', brick, game.chain);
    if (random() < 0.13 && game.pows.length < 3)
      game.pows.push({
        x: brick.x + brick.w / 2,
        y: brick.y + brick.h / 2,
        t: random.pick(POWER_UPS),
        r: 0,
      });
    if (game.left === 0) levelCleared();
  };

  const meetsPad = ball =>
    ball.vy > 0 &&
    ball.y + BALL_RADIUS >= game.py - 6 &&
    ball.y + BALL_RADIUS <= game.py + 10 &&
    Math.abs(ball.x - pad.x) <= pad.w / 2 + BALL_RADIUS * 0.7;

  const bounceOffPad = ball => {
    const angle = clamp((ball.x - pad.x) / (pad.w / 2), -1, 1) * 1.05;
    shoot(ball, angle, ballSpeed());
    ball.y = game.py - 6 - BALL_RADIUS;
    game.hits++;
    game.chain = 0;
    pad.bump = 1;
    emit('pad');
  };

  const collide = ball => {
    bounceOffWalls(ball, game.fw);
    if (meetsPad(ball)) return bounceOffPad(ball);
    for (const brick of game.bricks) {
      if (brick.dead || !bounceOffBrick(ball, brick)) continue;
      hitBrick(brick);
      return;
    }
  };

  const loseLife = () => {
    game.lives--;
    emit('lost', game.lives);
    if (game.lives <= 0) {
      game.dead = 0.001;
      game.pows = [];
      return;
    }
    resetBalls();
  };

  game.input = (code, [a, b]) => {
    if (code === 'x') pad.x = clampPad(a / 100);
    else if (code === 'd') pad.x = clampPad(pad.x + (a / 100) * 1.3);
    else if (code === 'l') launch();
    else if (code === 'u') keys.fill(0);
    else {
      if (a < 0 || a > 3) throw new Error('input');
      keys[a] = b ? 1 : 0;
    }
  };

  const settlePad = () => {
    pad.bump = Math.max(0, pad.bump - STEP * 5);
    game.wide = Math.max(0, game.wide - STEP);
    game.slow = Math.max(0, game.slow - STEP);
    pad.w += ((game.wide > 0 ? 1.5 : 1) * game.pw - pad.w) * Math.min(1, STEP * 8);
  };

  const die = () => {
    game.dead += STEP;
    if (game.dead > 0.9 && !game.over) {
      game.over = true;
      emit('end');
    }
  };

  const awaitLevel = () => {
    game.wait -= STEP;
    if (game.wait > 0) return;
    game.lv++;
    buildLevel();
  };

  const movePad = () => {
    const direction = (keys[1] || keys[3] ? 1 : 0) - (keys[0] || keys[2] ? 1 : 0);
    pad.x = clampPad(pad.x + direction * 1.3 * game.fw * STEP);
  };

  const moveBall = (ball, speed) => {
    if (ball.stuck) return restOnPad(ball);
    keepSpeed(ball, speed);
    const steps = Math.ceil((speed * STEP) / 4);
    for (let i = 0; i < steps && !ball.out && !(game.wait > 0); i++) {
      ball.x += (ball.vx * STEP) / steps;
      ball.y += (ball.vy * STEP) / steps;
      collide(ball);
      if (ball.y - BALL_RADIUS > game.fh) ball.out = true;
    }
    ball.spin += ball.vx * STEP * 0.02;
  };

  const movePowerUp = powerUp => {
    powerUp.y += 120 * STEP;
    powerUp.r += STEP * 3;
    if (
      powerUp.y + POWER_UP_RADIUS >= game.py - 8 &&
      powerUp.y - POWER_UP_RADIUS <= game.py + 8 &&
      Math.abs(powerUp.x - pad.x) <= pad.w / 2 + 12
    ) {
      powerUp.got = true;
      grantPowerUp(powerUp.t, powerUp.x);
    } else if (powerUp.y > game.fh + 20) powerUp.got = true;
  };

  game.step = () => {
    settlePad();
    game.t += STEP;
    for (const brick of game.bricks) brick.hit = Math.max(0, brick.hit - STEP * 4);
    if (game.dead) return die();
    if (game.wait > 0) return awaitLevel();
    movePad();
    const speed = ballSpeed();
    for (const ball of game.balls) moveBall(ball, speed);
    game.balls = game.balls.filter(ball => !ball.out);
    for (const powerUp of game.pows) movePowerUp(powerUp);
    game.pows = game.pows.filter(powerUp => !powerUp.got);
    if (!game.balls.length && !(game.wait > 0)) loseLife();
  };

  buildLevel();
  return game;
}
