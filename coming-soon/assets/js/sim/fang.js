import { STEP, clamp, cos, createRandom, sin } from './core.js';

const BUN_ASPECT = 0.71,
  SPRITE_COUNT = 6,
  MIN_SIZE = 300,
  MAX_SIZE = 4000;

export const INPUTS = { x: 1, d: 1, k: 2, u: 0, r: 2, s: 3 };

export function hitsBun(bun, pointX, pointY, scale) {
  const dx = pointX - bun.x,
    dy = pointY - bun.y,
    c = cos(bun.r),
    s = sin(bun.r),
    localX = ((dx * c + dy * s) * bun.f) / (bun.w * 0.45 * scale),
    localY = (-dx * s + dy * c) / (bun.w * BUN_ASPECT * 0.46 * scale);
  return localX * localX + localY * localY <= 1;
}

export function create({ seed, w, h }, emit = () => {}) {
  const random = createRandom(seed),
    keys = [0, 0, 0, 0];
  const game = {
    w: clamp(w, MIN_SIZE, MAX_SIZE),
    h: clamp(h, MIN_SIZE, MAX_SIZE),
    t: 0,
    next: 0.7,
    score: 0,
    lives: 3,
    streak: 0,
    slow: 0,
    buns: [],
    over: false,
    plate: { x: 0, y: 0, w: 140, bump: 0, shake: 0 },
  };
  const plate = game.plate;

  const fitPlate = () => {
    plate.w = clamp(game.w * 0.3, 118, 170);
    plate.y = game.h - Math.max(70, game.h * 0.11);
    plate.x = clamp(plate.x || game.w / 2, plate.w / 2, game.w - plate.w / 2);
  };

  const spawnBun = () => {
    const t = game.t,
      size = game.w < 600 ? 66 : 84;
    const burntChance = t < 5 ? 0 : Math.min(0.3, 0.1 + t * 0.004);
    const goldChance = t < 8 || game.buns.some(bun => bun.kind === 2 && bun.st === 0) ? 0 : 0.045;
    const roll = random(),
      kind = roll < goldChance ? 2 : roll < goldChance + burntChance ? 1 : 0;
    game.buns.push({
      kind,
      si: (random() * SPRITE_COUNT) | 0,
      w: size,
      st: 0,
      t: 0,
      x: random.between(size * 0.6, game.w - size * 0.6),
      y: -size,
      vy: (200 + Math.min(t * 8, 340)) * (game.h / 800) * random.between(0.9, 1.15),
      vx: random.between(-30, 30),
      r: random.between(-0.4, 0.4),
      vr: random.between(-1.2, 1.2),
      f: random() < 0.5 ? -1 : 1,
    });
    game.next = Math.max(0.36, 1.05 - t * 0.011) * random.between(0.8, 1.2);
  };

  const loseLife = () => {
    game.lives--;
    game.streak = 0;
    emit('lives', game.lives);
    if (game.lives <= 0) {
      game.over = true;
      emit('end');
    }
  };

  const catchBun = (bun, plateTop) => {
    bun.st = 1;
    bun.t = 0;
    bun.dx = bun.x - plate.x;
    if (bun.kind === 1) {
      plate.shake = 1;
      emit('burnt', plate.x, plateTop);
      loseLife();
      return;
    }
    const points = (bun.kind === 2 ? 5 : 1) * (game.streak >= 10 ? 2 : 1);
    game.streak++;
    game.score += points;
    plate.bump = 1;
    if (bun.kind === 2) game.slow = 3;
    emit('catch', bun, plateTop, points);
    if (game.streak === 10) emit('combo');
  };

  const swat = (x, y, scale) => {
    for (let i = game.buns.length - 1; i >= 0; i--) {
      const bun = game.buns[i];
      if (bun.kind !== 1 || bun.st !== 0 || !hitsBun(bun, x, y, scale)) continue;
      bun.st = 2;
      bun.vx = (bun.x < x ? -1 : 1) * random.between(500, 700);
      bun.vy = -random.between(350, 500);
      bun.vr = random.between(-14, 14);
      emit('swat', bun);
      return;
    }
  };

  game.input = (code, [a, b, c]) => {
    if (code === 'x') plate.x = a;
    else if (code === 'd') plate.x += a * 1.3;
    else if (code === 'u') keys.fill(0);
    else if (code === 'k') {
      if (a < 0 || a > 3) throw new Error('input');
      keys[a] = b ? 1 : 0;
    } else if (code === 'r') {
      game.w = clamp(a, MIN_SIZE, MAX_SIZE);
      game.h = clamp(b, MIN_SIZE, MAX_SIZE);
      fitPlate();
    } else swat(a, b, clamp(c, 100, 150) / 100);
  };

  game.step = () => {
    const dt = STEP,
      gameDt = dt * (game.slow > 0 ? 0.5 : 1);
    game.slow = Math.max(0, game.slow - dt);
    if (!game.over) {
      game.t += gameDt;
      game.next -= gameDt;
      if (game.next <= 0) spawnBun();
      const direction = (keys[1] || keys[3] ? 1 : 0) - (keys[0] || keys[2] ? 1 : 0);
      plate.x += direction * Math.min(760, game.w * 1.1) * dt;
    }
    plate.x = clamp(plate.x, plate.w / 2, game.w - plate.w / 2);
    plate.bump = Math.max(0, plate.bump - dt * 5);
    plate.shake = Math.max(0, plate.shake - dt * 2.5);
    const plateTop = plate.y - plate.w * 0.1;
    for (const bun of game.buns) {
      if (bun.st === 0) {
        const prevBottom = bun.y + bun.w * BUN_ASPECT * 0.44;
        bun.y += bun.vy * gameDt;
        bun.x += bun.vx * gameDt;
        bun.r += bun.vr * gameDt;
        if (bun.x < bun.w / 2 || bun.x > game.w - bun.w / 2) bun.vx *= -1;
        const bottom = bun.y + bun.w * BUN_ASPECT * 0.44;
        if (
          !game.over &&
          prevBottom < plateTop &&
          bottom >= plateTop &&
          Math.abs(bun.x - plate.x) < plate.w * 0.5 + bun.w * 0.15
        )
          catchBun(bun, plateTop);
        else if (bun.y - bun.w > game.h) {
          bun.st = 9;
          if (!game.over && bun.kind === 0) {
            emit('drop', bun.x);
            loseLife();
          }
        }
      } else if (bun.st === 1) {
        bun.t += dt;
        bun.x = plate.x + bun.dx;
        bun.y = plateTop - bun.w * BUN_ASPECT * 0.3;
        if (bun.t > 0.3) bun.st = 9;
      } else if (bun.st === 2) {
        bun.vy += 1400 * dt;
        bun.x += bun.vx * dt;
        bun.y += bun.vy * dt;
        bun.r += bun.vr * dt;
        if (bun.y - bun.w > game.h || bun.x < -bun.w || bun.x > game.w + bun.w) bun.st = 9;
      }
    }
    game.buns = game.buns.filter(bun => bun.st !== 9);
  };

  fitPlate();
  return game;
}
