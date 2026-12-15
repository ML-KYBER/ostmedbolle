window.bmoSpil.brud = (kit, sim) => {
  if (!sim) return location.reload();
  const { ctx, snd: sound, R: random, clamp, INK } = kit;
  const { BALL_RADIUS } = sim;
  const BRICK_COLORS = { 1: '#FFD54A', 2: '#FFB43F', 3: '#5A4636' };
  const POWER_UP_COLORS = { bred: '#FFD54A', tre: '#FF632C', ro: '#FFF9EE', liv: '#FFB43F' };
  const POWER_UP_TEXTS = {
    bred: 'Bred tallerken!',
    ro: 'Ro på!',
    liv: '+1 liv',
    tre: 'Tre boller!',
  };
  const KEYS = { ArrowLeft: 0, ArrowRight: 1, a: 2, d: 3 };
  let game = null,
    drag = null;
  const view = { sc: 1, fx: 0, fy: 0 };

  const fitView = () => {
    const top = kit.top + 8,
      areaHeight = kit.H - top - 14,
      areaWidth = kit.W - 16;
    view.sc = Math.min(areaWidth / game.fw, areaHeight / game.fh);
    view.fx = (kit.W - game.fw * view.sc) / 2;
    view.fy = top + (areaHeight - game.fh * view.sc) / 2;
  };
  const toScreenX = x => view.fx + x * view.sc,
    toScreenY = y => view.fy + y * view.sc;

  const effect = (name, a, b, c) => {
    if (name === 'level') kit.pop(kit.W / 2, toScreenY(game.fh * 0.5), `Bane ${a + 1}`);
    else if (name === 'launch') sound.plop(0.3);
    else if (name === 'power') {
      if (a === 'liv') kit.lives(c);
      kit.pop(toScreenX(b), toScreenY(game.py) - 34, POWER_UP_TEXTS[a], '#C98A00');
      sound.gold();
    } else if (name === 'cleared') {
      kit.pop(kit.W / 2, toScreenY(game.fh * 0.45), `Bane klaret! +${a}`);
      kit.burst(
        kit.W / 2,
        toScreenY(game.fh * 0.45),
        30,
        ['#FFD54A', '#FFB43F', '#FF632C', '#FFF1B8'],
        1.4,
      );
      sound.combo();
    } else if (name === 'steel') sound.tone('square', 300, 280, 0.05, 0.05);
    else if (name === 'crack') {
      sound.tone('triangle', 500, 420, 0.07, 0.12);
      kit.burst(toScreenX(a.x + a.w / 2), toScreenY(a.y + a.h / 2), 4, ['#FFB43F', '#E8A21A'], 0.4);
    } else if (name === 'smash') {
      const centerX = toScreenX(a.x + a.w / 2),
        centerY = toScreenY(a.y + a.h / 2);
      kit.burst(
        centerX,
        centerY,
        12,
        a.t === 2 ? ['#FFB43F', '#E8A21A', '#FFD54A'] : ['#FFD54A', '#FFF1B8', '#FFB43F'],
        0.7,
      );
      sound.crunch();
      if (b >= 4 && b % 2 === 0) kit.pop(centerX, centerY - 10, `Kæde ×${b}`);
    } else if (name === 'pad') sound.plop(0.35);
    else if (name === 'lost') {
      kit.lives(a);
      kit.hit();
      sound.av();
      kit.pop(toScreenX(game.pad.x), toScreenY(game.py) - 40, 'Øv!');
    }
  };

  const drawField = () => {
    const x = toScreenX(0),
      y = toScreenY(0),
      w = game.fw * view.sc,
      h = game.fh * view.sc,
      corner = 16,
      colors = kit.colors();
    ctx.fillStyle = colors.shadow;
    ctx.beginPath();
    ctx.roundRect(x + 5, y + 5, w, h, corner);
    ctx.fill();
    ctx.fillStyle = colors.board;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, corner);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = colors.dots;
    const gap = 20 * view.sc;
    for (let dotY = y + gap / 2; dotY < y + h; dotY += gap)
      for (let dotX = x + gap / 2; dotX < x + w; dotX += gap) ctx.fillRect(dotX, dotY, 2, 2);
    ctx.restore();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = colors.line;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, corner);
    ctx.stroke();
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = colors.dash;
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
      w = brick.w * view.sc,
      h = brick.h * view.sc,
      path = new Path2D();
    path.roundRect(x, y, w, h, Math.min(5 * view.sc, h * 0.35));
    ctx.fillStyle = brick.t === 3 ? kit.colors().hard : BRICK_COLORS[brick.t];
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
      w = pad.w * view.sc,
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
    const radius = 14 * view.sc;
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
    kit.scenery('felt');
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
          w: BALL_RADIUS * 2.5 * view.sc,
        },
        1,
        1,
      );
    if (game.balls.some(ball => ball.stuck) && !game.dead && !(game.wait > 0)) {
      ctx.save();
      ctx.font = `400 ${Math.round(24 * Math.max(0.8, view.sc))}px "Caveat Brush", cursive`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = 0.65 + Math.sin(game.t * 5) * 0.35;
      const textX = toScreenX(game.pad.x),
        textY = toScreenY(game.py - 52);
      ctx.lineWidth = 5;
      ctx.strokeStyle = kit.colors().promptEdge;
      ctx.strokeText(kit.fine ? 'Klik!' : 'Tryk!', textX, textY);
      ctx.fillStyle = kit.colors().prompt;
      ctx.fillText(kit.fine ? 'Klik!' : 'Tryk!', textX, textY);
      ctx.restore();
    }
  };

  return {
    start(state) {
      game = state;
      drag = null;
      fitView();
      kit.lives(3);
    },
    stop() {
      game = null;
      drag = null;
    },
    effect,
    draw,
    resize() {
      if (game) fitView();
    },
    down(e) {
      if (!game) return;
      if (e.pointerType === 'mouse') {
        kit.input('l');
        return;
      }
      drag = { id: e.pointerId, x: e.clientX, x0: e.clientX };
    },
    move(e) {
      if (!game) return;
      if (e.pointerType === 'mouse') {
        kit.input('x', Math.round(((e.clientX - view.fx) / view.sc) * 100));
        return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      kit.input('d', Math.round(((e.clientX - drag.x) / view.sc) * 100));
      drag.x = e.clientX;
    },
    up(e) {
      if (!drag || drag.id !== e.pointerId) return;
      if (Math.abs(e.clientX - drag.x0) < 12) kit.input('l');
      drag = null;
    },
    key(key, down) {
      if (key in KEYS) kit.input('k', KEYS[key], down ? 1 : 0);
      if (down && (key === ' ' || key === 'ArrowUp' || key === 'w' || key === 'Enter'))
        kit.input('l');
    },
  };
};
