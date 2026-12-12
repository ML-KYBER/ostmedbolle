import { STEP, atan2, clamp, cos, createRandom, hypot, sin } from './core.js';

export const BALL_RADIUS = 9;

const LEVELS = [
  ['11111111', '11111111', '22222222', '11111111', '11111111'],
  ['...22...', '..2112..', '.211112.', '21111112', '22222222'],
  ['111..2...2..11.', '1..1.22.22.1..1', '111..2.2.2.1..1', '1..1.2...2.1..1', '111..2...2..11.'],
  ['2.2.2.2.', '.1.1.1.1', '1.1.1.1.', '.2.2.2.2', '1.1.1.1.', '33....33'],
  ['.22...22.', '2112.2112', '211111112', '.2111112.', '..21112..', '...212...', '....2....'],
];
export const BRICK_KINDS = {
  1: { hp: 1, pts: 10 },
  2: { hp: 2, pts: 15 },
  3: { hp: Infinity, pts: 0 },
};
const POWER_UPS = ['bred', 'bred', 'tre', 'tre', 'ro', 'ro', 'liv'];

export const INPUTS = { x: 1, d: 1, l: 0, k: 2, u: 0 };

export const fieldSize = (w, h, top) =>
  (w - 16) / (h - top - 22) > 1.15 ? [600, 420] : [400, 600];

export function create({ seed, w, h, top }, emit = () => {}) {
  const random = createRandom(seed),
    keys = [0, 0, 0, 0],
    [fieldWidth, fieldHeight] = fieldSize(w, h, top);
  const game = {
    fw: fieldWidth,
    fh: fieldHeight,
    py: fieldHeight - 40,
    pw: (76 * fieldWidth) / 400,
    lv: 0,
    lives: 3,
    score: 0,
    pad: { x: fieldWidth / 2, w: (76 * fieldWidth) / 400, bump: 0 },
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
  };
  const pad = game.pad;

  const ballSpeed = () =>
    game.base * (game.slow > 0 ? 0.7 : 1) * (1 + Math.min(0.35, game.hits * 0.012));

  const clampPad = x => clamp(x, pad.w / 2 + 4, game.fw - pad.w / 2 - 4);

  const resetBalls = () => {
    game.balls = [
      {
        x: pad.x,
        y: game.py - 6 - BALL_RADIUS,
        vx: 0,
        vy: 0,
        stuck: true,
        spin: 0,
        s: random.between(0, 6) | 0,
      },
    ];
    game.wide = 0;
    game.slow = 0;
    game.pows = [];
    game.chain = 0;
  };

  const buildLevel = () => {
    const rows = LEVELS[game.lv % LEVELS.length],
      cols = rows[0].length,
      gap = 4,
      brickWidth = (game.fw - 28 - gap * (cols - 1)) / cols,
      brickHeight = cols > 10 ? 14 : 17;
    game.bricks = [];
    rows.forEach((row, j) =>
      [...row].forEach((cell, i) => {
        if (cell === '.') return;
        const kind = +cell;
        game.bricks.push({
          x: 14 + i * (brickWidth + gap),
          y: 64 + j * (brickHeight + gap),
          w: brickWidth,
          h: brickHeight,
          t: kind,
          hp: BRICK_KINDS[kind].hp,
          hit: 0,
          dead: false,
        });
      }),
    );
    game.left = game.bricks.filter(brick => brick.t !== 3).length;
    game.base = (Math.min(520, 300 + game.lv * 28) * game.fh) / 600;
    game.hits = 0;
    resetBalls();
    if (game.lv) emit('level', game.lv);
  };

  const launch = () => {
    if (game.dead || game.wait > 0) return;
    for (const ball of game.balls) {
      if (!ball.stuck) continue;
      const angle = random.between(-0.35, 0.35),
        speed = ballSpeed();
      ball.vx = sin(angle) * speed;
      ball.vy = -cos(angle) * speed;
      ball.stuck = false;
      emit('launch');
    }
  };

  const grantPowerUp = (type, x) => {
    if (type === 'bred') game.wide = 12;
    else if (type === 'ro') game.slow = 10;
    else if (type === 'liv') game.lives = Math.min(5, game.lives + 1);
    else {
      const source = game.balls.find(ball => !ball.stuck) || game.balls[0];
      for (const spread of [-0.45, 0.45]) {
        if (game.balls.length >= 6) break;
        const speed = hypot(source.vx, source.vy) || ballSpeed(),
          angle = atan2(source.vx, -source.vy) + spread;
        game.balls.push({
          x: source.x,
          y: source.y,
          vx: sin(angle) * speed,
          vy: -cos(angle) * speed,
          stuck: source.stuck,
          spin: 0,
          s: random.between(0, 6) | 0,
        });
      }
    }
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
    if (brick.t === 3) {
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

  const collide = ball => {
    if (ball.x < BALL_RADIUS) {
      ball.x = BALL_RADIUS;
      ball.vx = Math.abs(ball.vx);
    } else if (ball.x > game.fw - BALL_RADIUS) {
      ball.x = game.fw - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx);
    }
    if (ball.y < BALL_RADIUS) {
      ball.y = BALL_RADIUS;
      ball.vy = Math.abs(ball.vy);
    }
    if (
      ball.vy > 0 &&
      ball.y + BALL_RADIUS >= game.py - 6 &&
      ball.y + BALL_RADIUS <= game.py + 10 &&
      Math.abs(ball.x - pad.x) <= pad.w / 2 + BALL_RADIUS * 0.7
    ) {
      const angle = clamp((ball.x - pad.x) / (pad.w / 2), -1, 1) * 1.05,
        speed = ballSpeed();
      ball.vx = sin(angle) * speed;
      ball.vy = -cos(angle) * speed;
      ball.y = game.py - 6 - BALL_RADIUS;
      game.hits++;
      game.chain = 0;
      pad.bump = 1;
      emit('pad');
      return;
    }
    for (const brick of game.bricks) {
      if (brick.dead) continue;
      const nearX = clamp(ball.x, brick.x, brick.x + brick.w),
        nearY = clamp(ball.y, brick.y, brick.y + brick.h),
        dx = ball.x - nearX,
        dy = ball.y - nearY;
      if (dx * dx + dy * dy > BALL_RADIUS * BALL_RADIUS) continue;
      if (!dx && !dy) ball.vy = -ball.vy;
      else if (Math.abs(dx) > Math.abs(dy)) {
        ball.vx = dx > 0 ? Math.abs(ball.vx) : -Math.abs(ball.vx);
        ball.x = nearX + Math.sign(dx) * BALL_RADIUS;
      } else {
        ball.vy = dy > 0 ? Math.abs(ball.vy) : -Math.abs(ball.vy);
        ball.y = nearY + Math.sign(dy) * BALL_RADIUS;
      }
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

  game.step = () => {
    const dt = STEP;
    pad.bump = Math.max(0, pad.bump - dt * 5);
    game.wide = Math.max(0, game.wide - dt);
    game.slow = Math.max(0, game.slow - dt);
    pad.w += ((game.wide > 0 ? 1.5 : 1) * game.pw - pad.w) * Math.min(1, dt * 8);
    game.t += dt;
    for (const brick of game.bricks) brick.hit = Math.max(0, brick.hit - dt * 4);
    if (game.dead) {
      game.dead += dt;
      if (game.dead > 0.9 && !game.over) {
        game.over = true;
        emit('end');
      }
      return;
    }
    if (game.wait > 0) {
      game.wait -= dt;
      if (game.wait <= 0) {
        game.lv++;
        buildLevel();
      }
      return;
    }
    const direction = (keys[1] || keys[3] ? 1 : 0) - (keys[0] || keys[2] ? 1 : 0);
    pad.x = clampPad(pad.x + direction * 1.3 * game.fw * dt);
    const speed = ballSpeed();
    for (const ball of game.balls) {
      if (ball.stuck) {
        ball.x = pad.x;
        ball.y = game.py - 6 - BALL_RADIUS;
        continue;
      }
      const currentSpeed = hypot(ball.vx, ball.vy) || 1;
      ball.vx *= speed / currentSpeed;
      ball.vy *= speed / currentSpeed;
      if (Math.abs(ball.vy) < speed * 0.28) {
        ball.vy = (ball.vy < 0 ? -1 : 1) * speed * 0.28;
        ball.vx = (ball.vx < 0 ? -1 : 1) * Math.sqrt(speed * speed - ball.vy * ball.vy);
      }
      const steps = Math.ceil((speed * dt) / 4);
      for (let i = 0; i < steps && !ball.out && !(game.wait > 0); i++) {
        ball.x += (ball.vx * dt) / steps;
        ball.y += (ball.vy * dt) / steps;
        collide(ball);
        if (ball.y - BALL_RADIUS > game.fh) ball.out = true;
      }
      ball.spin += ball.vx * dt * 0.02;
    }
    game.balls = game.balls.filter(ball => !ball.out);
    for (const powerUp of game.pows) {
      powerUp.y += 120 * dt;
      powerUp.r += dt * 3;
      if (
        powerUp.y + 14 >= game.py - 8 &&
        powerUp.y - 14 <= game.py + 8 &&
        Math.abs(powerUp.x - pad.x) <= pad.w / 2 + 12
      ) {
        powerUp.got = true;
        grantPowerUp(powerUp.t, powerUp.x);
      } else if (powerUp.y > game.fh + 20) powerUp.got = true;
    }
    game.pows = game.pows.filter(powerUp => !powerUp.got);
    if (!game.balls.length && !(game.wait > 0)) loseLife();
  };

  buildLevel();
  return game;
}
