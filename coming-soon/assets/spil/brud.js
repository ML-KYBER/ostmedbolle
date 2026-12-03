window.bmoSpil.brud = kit => {
  const { ctx, snd: sound, R: random, clamp, INK } = kit;
  const BALL_RADIUS = 9;
  const LEVELS = [
    ['11111111', '11111111', '22222222', '11111111', '11111111'],
    ['...22...', '..2112..', '.211112.', '21111112', '22222222'],
    ['111..2...2..11.', '1..1.22.22.1..1', '111..2.2.2.1..1', '1..1.2...2.1..1', '111..2...2..11.'],
    ['2.2.2.2.', '.1.1.1.1', '1.1.1.1.', '.2.2.2.2', '1.1.1.1.', '33....33'],
    ['.22...22.', '2112.2112', '211111112', '.2111112.', '..21112..', '...212...', '....2....'],
  ];
  const BRICK_KINDS = {
    1: { hp: 1, col: '#FFD54A', pts: 10 },
    2: { hp: 2, col: '#FFB43F', pts: 15 },
    3: { hp: Infinity, col: '#5A4636', pts: 0 },
  };
  const POWER_UPS = ['bred', 'bred', 'tre', 'tre', 'ro', 'ro', 'liv'];
  const POWER_UP_COLORS = { bred: '#FFD54A', tre: '#FF632C', ro: '#FFF9EE', liv: '#FFB43F' };
  let game = null,
    drag = null;

  const fitView = () => {
    const top = kit.top + 8,
      areaHeight = kit.H - top - 14,
      areaWidth = kit.W - 16;
    game.sc = Math.min(areaWidth / game.fw, areaHeight / game.fh);
    game.fx = (kit.W - game.fw * game.sc) / 2;
    game.fy = top + (areaHeight - game.fh * game.sc) / 2;
  };
  const fieldSize = () => ((kit.W - 16) / (kit.H - kit.top - 22) > 1.15 ? [600, 420] : [400, 600]);
  const toScreenX = x => game.fx + x * game.sc,
    toScreenY = y => game.fy + y * game.sc;
  const ballSpeed = () =>
    game.base * (game.slow > 0 ? 0.7 : 1) * (1 + Math.min(0.35, game.hits * 0.012));

  const resetBalls = () => {
    game.balls = [
      {
        x: game.pad.x,
        y: game.py - 6 - BALL_RADIUS,
        vx: 0,
        vy: 0,
        stuck: true,
        spin: 0,
        s: random(0, 6) | 0,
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
    if (game.lv) kit.pop(kit.W / 2, toScreenY(game.fh * 0.5), `Bane ${game.lv + 1}`);
  };

  const launch = () => {
    if (!game || game.dead || game.wait > 0) return;
    for (const ball of game.balls) {
      if (!ball.stuck) continue;
      const angle = random(-0.35, 0.35),
        speed = ballSpeed();
      ball.vx = Math.sin(angle) * speed;
      ball.vy = -Math.cos(angle) * speed;
      ball.stuck = false;
      sound.plop(0.3);
    }
  };

  const grantPowerUp = (type, x) => {
    const popX = toScreenX(x),
      popY = toScreenY(game.py) - 34;
    if (type === 'bred') {
      game.wide = 12;
      kit.pop(popX, popY, 'Bred tallerken!', '#C98A00');
    } else if (type === 'ro') {
      game.slow = 10;
      kit.pop(popX, popY, 'Ro på!', '#C98A00');
    } else if (type === 'liv') {
      game.lives = Math.min(5, game.lives + 1);
      kit.lives(game.lives);
      kit.pop(popX, popY, '+1 liv', '#C98A00');
    } else {
      const source = game.balls.find(ball => !ball.stuck) || game.balls[0];
      for (const spread of [-0.45, 0.45]) {
        if (game.balls.length >= 6) break;
        const speed = Math.hypot(source.vx, source.vy) || ballSpeed(),
          angle = Math.atan2(source.vx, -source.vy) + spread;
        game.balls.push({
          x: source.x,
          y: source.y,
          vx: Math.sin(angle) * speed,
          vy: -Math.cos(angle) * speed,
          stuck: source.stuck,
          spin: 0,
          s: random(0, 6) | 0,
        });
      }
      kit.pop(popX, popY, 'Tre boller!', '#C98A00');
    }
    sound.gold();
  };

  const levelCleared = () => {
    const bonus = 100 * (game.lv + 1);
    game.score += bonus;
    kit.score(game.score);
    kit.pop(kit.W / 2, toScreenY(game.fh * 0.45), `Bane klaret! +${bonus}`);
    kit.burst(
      kit.W / 2,
      toScreenY(game.fh * 0.45),
      30,
      ['#FFD54A', '#FFB43F', '#FF632C', '#FFF1B8'],
      1.4,
    );
    sound.combo();
    game.wait = 1.5;
  };

  const hitBrick = brick => {
    brick.hit = 1;
    if (brick.t === 3) {
      sound.tone('square', 300, 280, 0.05, 0.05);
      return;
    }
    brick.hp--;
    game.chain++;
    const points = BRICK_KINDS[brick.t].pts + Math.min(20, (game.chain - 1) * 2),
      centerX = toScreenX(brick.x + brick.w / 2),
      centerY = toScreenY(brick.y + brick.h / 2);
    game.score += points;
    kit.score(game.score);
    if (brick.hp > 0) {
      sound.tone('triangle', 500, 420, 0.07, 0.12);
      kit.burst(centerX, centerY, 4, ['#FFB43F', '#E8A21A'], 0.4);
      return;
    }
    brick.dead = true;
    game.left--;
    kit.burst(
      centerX,
      centerY,
      12,
      brick.t === 2 ? ['#FFB43F', '#E8A21A', '#FFD54A'] : ['#FFD54A', '#FFF1B8', '#FFB43F'],
      0.7,
    );
    sound.crunch();
    if (game.chain >= 4 && game.chain % 2 === 0)
      kit.pop(centerX, centerY - 10, `Kæde ×${game.chain}`);
    if (Math.random() < 0.13 && game.pows.length < 3)
      game.pows.push({
        x: brick.x + brick.w / 2,
        y: brick.y + brick.h / 2,
        t: kit.pick(POWER_UPS),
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
    const pad = game.pad;
    if (
      ball.vy > 0 &&
      ball.y + BALL_RADIUS >= game.py - 6 &&
      ball.y + BALL_RADIUS <= game.py + 10 &&
      Math.abs(ball.x - pad.x) <= pad.w / 2 + BALL_RADIUS * 0.7
    ) {
      const angle = clamp((ball.x - pad.x) / (pad.w / 2), -1, 1) * 1.05,
        speed = ballSpeed();
      ball.vx = Math.sin(angle) * speed;
      ball.vy = -Math.cos(angle) * speed;
      ball.y = game.py - 6 - BALL_RADIUS;
      game.hits++;
      game.chain = 0;
      pad.bump = 1;
      sound.plop(0.35);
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
    kit.lives(game.lives);
    kit.hit();
    sound.av();
    kit.pop(toScreenX(game.pad.x), toScreenY(game.py) - 40, 'Øv!');
    if (game.lives <= 0) {
      game.dead = 0.001;
      game.pows = [];
      return;
    }
    resetBalls();
  };

  const update = dt => {
    if (!game) return;
    const pad = game.pad;
    pad.bump = Math.max(0, pad.bump - dt * 5);
    game.wide = Math.max(0, game.wide - dt);
    game.slow = Math.max(0, game.slow - dt);
    pad.w += ((game.wide > 0 ? 1.5 : 1) * game.pw - pad.w) * Math.min(1, dt * 8);
    game.t += dt;
    for (const brick of game.bricks) brick.hit = Math.max(0, brick.hit - dt * 4);
    if (game.dead) {
      game.dead += dt;
      if (game.dead > 0.9 && !game.done) {
        game.done = true;
        kit.end();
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
    const direction =
      (kit.keys.ArrowRight || kit.keys.d ? 1 : 0) - (kit.keys.ArrowLeft || kit.keys.a ? 1 : 0);
    pad.x = clamp(pad.x + direction * 1.3 * game.fw * dt, pad.w / 2 + 4, game.fw - pad.w / 2 - 4);
    const speed = ballSpeed();
    for (const ball of game.balls) {
      if (ball.stuck) {
        ball.x = pad.x;
        ball.y = game.py - 6 - BALL_RADIUS;
        continue;
      }
      const currentSpeed = Math.hypot(ball.vx, ball.vy) || 1;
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

  const drawField = () => {
    const x = toScreenX(0),
      y = toScreenY(0),
      w = game.fw * game.sc,
      h = game.fh * game.sc,
      corner = 16;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(x + 5, y + 5, w, h, corner);
    ctx.fill();
    ctx.fillStyle = '#FFF9EE';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, corner);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(43,29,20,.07)';
    const gap = 20 * game.sc;
    for (let dotY = y + gap / 2; dotY < y + h; dotY += gap)
      for (let dotX = x + gap / 2; dotX < x + w; dotX += gap) ctx.fillRect(dotX, dotY, 2, 2);
    ctx.restore();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, corner);
    ctx.stroke();
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(224,80,29,.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 12, toScreenY(game.fh - 10));
    ctx.lineTo(x + w - 12, toScreenY(game.fh - 10));
    ctx.stroke();
    ctx.restore();
  };

  const drawBrick = brick => {
    const jitter = brick.hit ? random(-1, 1) * 2 * brick.hit : 0,
      x = toScreenX(brick.x) + jitter,
      y = toScreenY(brick.y),
      w = brick.w * game.sc,
      h = brick.h * game.sc,
      path = new Path2D();
    path.roundRect(x, y, w, h, Math.min(5 * game.sc, h * 0.35));
    ctx.fillStyle = BRICK_KINDS[brick.t].col;
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    if (brick.t === 3) {
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      for (const [fracX, fracY] of [
        [0.2, 0.3],
        [0.55, 0.65],
        [0.8, 0.35],
      ]) {
        ctx.beginPath();
        ctx.arc(x + w * fracX, y + h * fracY, h * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillRect(x, y, w, h * 0.25);
      ctx.fillStyle = 'rgba(201,138,0,.38)';
      for (const [fracX, fracY, fracRadius] of [
        [0.28, 0.6, 0.16],
        [0.7, 0.42, 0.12],
      ]) {
        ctx.beginPath();
        ctx.ellipse(
          x + w * fracX,
          y + h * fracY,
          h * fracRadius * 1.3,
          h * fracRadius,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      if (brick.t === 2 && brick.hp === 1) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.45, y);
        ctx.lineTo(x + w * 0.52, y + h * 0.45);
        ctx.lineTo(x + w * 0.44, y + h * 0.7);
        ctx.lineTo(x + w * 0.5, y + h);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke(path);
  };

  const drawPad = () => {
    const pad = game.pad,
      w = pad.w * game.sc,
      h = w * 0.2,
      squash = 1 + pad.bump * 0.06;
    ctx.save();
    ctx.translate(toScreenX(pad.x), toScreenY(game.py));
    ctx.scale(squash, 1 / squash);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = INK;
    for (const [dy, rx, ry, color, outlined] of [
      [h * 0.2, w / 2, h / 2, '#E3D6BD', true],
      [0, w / 2, h / 2, '#FFF9EE', true],
      [0, w * 0.32, h * 0.28, '#EFE5D2', false],
    ]) {
      ctx.beginPath();
      ctx.ellipse(0, dy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      if (outlined) ctx.stroke();
    }
    ctx.restore();
  };

  const drawPowerUp = powerUp => {
    const radius = 14 * game.sc;
    ctx.save();
    ctx.translate(toScreenX(powerUp.x), toScreenY(powerUp.y));
    ctx.rotate(Math.sin(powerUp.r) * 0.2);
    ctx.fillStyle = POWER_UP_COLORS[powerUp.t];
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.lineWidth = Math.max(1.5, radius * 0.16);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (powerUp.t === 'bred') {
      ctx.moveTo(-radius * 0.55, 0);
      ctx.lineTo(radius * 0.55, 0);
      ctx.moveTo(-radius * 0.3, -radius * 0.25);
      ctx.lineTo(-radius * 0.55, 0);
      ctx.lineTo(-radius * 0.3, radius * 0.25);
      ctx.moveTo(radius * 0.3, -radius * 0.25);
      ctx.lineTo(radius * 0.55, 0);
      ctx.lineTo(radius * 0.3, radius * 0.25);
      ctx.stroke();
    } else if (powerUp.t === 'tre') {
      for (const offset of [-0.45, 0, 0.45]) {
        ctx.moveTo(offset * radius + radius * 0.17, 0);
        ctx.arc(offset * radius, 0, radius * 0.17, 0, Math.PI * 2);
      }
      ctx.fill();
    } else if (powerUp.t === 'ro') {
      ctx.arc(0, 0, radius * 0.55, 0, Math.PI * 2);
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -radius * 0.35);
      ctx.moveTo(0, 0);
      ctx.lineTo(radius * 0.25, radius * 0.12);
      ctx.stroke();
    } else {
      ctx.moveTo(0, radius * 0.5);
      ctx.bezierCurveTo(
        -radius * 0.9,
        -radius * 0.05,
        -radius * 0.45,
        -radius * 0.75,
        0,
        -radius * 0.3,
      );
      ctx.bezierCurveTo(
        radius * 0.45,
        -radius * 0.75,
        radius * 0.9,
        -radius * 0.05,
        0,
        radius * 0.5,
      );
      ctx.fill();
    }
    ctx.restore();
  };

  const draw = () => {
    if (!game) return;
    drawField();
    for (const brick of game.bricks) if (!brick.dead) drawBrick(brick);
    for (const powerUp of game.pows) drawPowerUp(powerUp);
    drawPad();
    for (const ball of game.balls)
      kit.drawBun(
        {
          s: kit.sprites[ball.s % kit.sprites.length],
          x: toScreenX(ball.x),
          y: toScreenY(ball.y),
          r: ball.spin,
          f: 1,
          w: BALL_RADIUS * 2.5 * game.sc,
        },
        1,
        1,
      );
    if (game.balls.some(ball => ball.stuck) && !game.dead && !(game.wait > 0)) {
      ctx.save();
      ctx.font = `400 ${Math.round(24 * Math.max(0.8, game.sc))}px "Caveat Brush", cursive`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = 0.65 + Math.sin(game.t * 5) * 0.35;
      const textX = toScreenX(game.pad.x),
        textY = toScreenY(game.py - 52);
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#F9F3E8';
      ctx.strokeText(kit.fine ? 'Klik!' : 'Tryk!', textX, textY);
      ctx.fillStyle = '#E0501D';
      ctx.fillText(kit.fine ? 'Klik!' : 'Tryk!', textX, textY);
      ctx.restore();
    }
  };

  return {
    start() {
      const [fieldWidth, fieldHeight] = fieldSize();
      game = {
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
        done: false,
        sc: 1,
        fx: 0,
        fy: 0,
        t: 0,
        base: 300,
        left: 0,
      };
      fitView();
      buildLevel();
      kit.lives(3);
    },
    stop() {
      game = null;
      drag = null;
    },
    update,
    draw,
    resize() {
      if (game) fitView();
    },
    down(e) {
      if (!game) return;
      if (e.pointerType === 'mouse') {
        launch();
        return;
      }
      drag = { id: e.pointerId, x: e.clientX, x0: e.clientX };
    },
    move(e) {
      if (!game) return;
      const pad = game.pad;
      if (e.pointerType === 'mouse') {
        pad.x = clamp((e.clientX - game.fx) / game.sc, pad.w / 2 + 4, game.fw - pad.w / 2 - 4);
        return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      pad.x = clamp(
        pad.x + ((e.clientX - drag.x) / game.sc) * 1.3,
        pad.w / 2 + 4,
        game.fw - pad.w / 2 - 4,
      );
      drag.x = e.clientX;
    },
    up(e) {
      if (!drag || drag.id !== e.pointerId) return;
      if (Math.abs(e.clientX - drag.x0) < 12) launch();
      drag = null;
    },
    key(key) {
      if (key === ' ' || key === 'ArrowUp' || key === 'w' || key === 'Enter') launch();
    },
  };
};
