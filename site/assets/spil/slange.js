window.bmoSpil.slange = (kit, sim) => {
  if (!sim) return location.reload();
  const { ctx, snd: sound, R: random, clamp, INK } = kit;
  const KEY_DIRECTIONS = {
    ArrowUp: 0,
    w: 0,
    ArrowDown: 1,
    s: 1,
    ArrowLeft: 2,
    a: 2,
    ArrowRight: 3,
    d: 3,
  };
  const CHEESE_COLORS = ['#FFD54A', '#FFB43F', '#FFF1B8'];
  let game = null,
    swipe = null;
  const view = { c: 30, ox: 0, oy: 0, blink: 2 };

  const layout = () => {
    const top = kit.top + 10,
      areaWidth = kit.W - 24,
      areaHeight = kit.H - top - 18;
    view.c = Math.max(8, Math.floor(Math.min(areaWidth / game.cols, areaHeight / game.rows)));
    view.ox = Math.round((kit.W - view.c * game.cols) / 2);
    view.oy = Math.round(top + (areaHeight - view.c * game.rows) / 2);
  };

  const cellCenter = (x, y) => [view.ox + (x + 0.5) * view.c, view.oy + (y + 0.5) * view.c];

  const effect = (name, item, golden) => {
    if (name === 'die') {
      const [x, y] = cellCenter(item.x, item.y);
      kit.burst(x, y, 22, kit.BREAD, 1.2);
      kit.pop(x, y - view.c, 'Av!');
      sound.av();
    } else if (name === 'eat') {
      const [x, y] = cellCenter(item.x, item.y);
      kit.burst(x, y, golden ? 24 : 12, golden ? kit.GOLD : CHEESE_COLORS, golden ? 1.2 : 0.8);
      kit.pop(x, y - view.c * 0.6, golden ? '+5' : '+1', golden ? '#C98A00' : '#E0501D');
      if (golden) sound.gold();
      else sound.crunch();
    } else if (name === 'full') {
      kit.pop(kit.W / 2, kit.H * 0.4, 'Fuld plade!');
      sound.combo();
    } else if (name === 'goldGone') {
      const [x, y] = cellCenter(item.x, item.y);
      kit.burst(x, y, 10, kit.GOLD, 0.6);
    }
  };

  const update = dt => {
    if (!game) return;
    view.blink -= dt;
    if (view.blink < -0.14) view.blink = random(2, 4.5);
  };

  const drawBoard = () => {
    const { c: cell, ox: offsetX, oy: offsetY } = view,
      { cols, rows } = game,
      w = cell * cols,
      h = cell * rows,
      corner = Math.min(18, cell * 0.6),
      colors = kit.colors();
    ctx.fillStyle = colors.shadow;
    ctx.beginPath();
    ctx.roundRect(offsetX + 5, offsetY + 5, w, h, corner);
    ctx.fill();
    ctx.fillStyle = colors.board;
    ctx.beginPath();
    ctx.roundRect(offsetX, offsetY, w, h, corner);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = colors.check;
    for (let y = 0; y < rows; y++)
      for (let x = y & 1; x < cols; x += 2)
        ctx.fillRect(offsetX + x * cell, offsetY + y * cell, cell, cell);
    ctx.restore();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = colors.line;
    ctx.beginPath();
    ctx.roundRect(offsetX, offsetY, w, h, corner);
    ctx.stroke();
  };

  const drawCheese = (x, y, cell, t) => {
    const size = cell * Math.min(1, t * 5) * (1 + Math.sin(t * 5) * 0.05),
      triangle = new Path2D();
    if (size <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    triangle.moveTo(-0.42 * size, 0.3 * size);
    triangle.lineTo(0.42 * size, 0.3 * size);
    triangle.lineTo(0.42 * size, -0.3 * size);
    triangle.closePath();
    ctx.fillStyle = '#FFD54A';
    ctx.fill(triangle);
    ctx.save();
    ctx.clip(triangle);
    ctx.fillStyle = '#FFB43F';
    ctx.fillRect(-0.42 * size, 0.19 * size, 0.84 * size, 0.11 * size);
    ctx.fillStyle = 'rgba(201,138,0,.45)';
    for (const [holeX, holeY, holeRadius] of [
      [0.24, 0.02, 0.08],
      [0.04, 0.14, 0.055],
      [0.32, -0.15, 0.05],
    ]) {
      ctx.beginPath();
      ctx.arc(holeX * size, holeY * size, holeRadius * size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.6, cell * 0.07);
    ctx.strokeStyle = INK;
    ctx.stroke(triangle);
    ctx.restore();
  };

  const drawSmoke = (x, y) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(107,90,76,.55)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const startX = x + side * view.c * 0.14;
      ctx.beginPath();
      ctx.moveTo(startX, y);
      for (let j = 1; j <= 5; j++)
        ctx.lineTo(startX + Math.sin(kit.now * 0.006 + j + side) * 2.5, y - j * view.c * 0.09);
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawStar = (x, y, size) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const radius = i % 2 ? size * 0.35 : size,
        angle = (i * Math.PI) / 4;
      ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  const drawFace = ([x, y]) => {
    const cell = view.c,
      dir = game.dir,
      lineWidth = Math.max(1.4, cell * 0.055);
    ctx.save();
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = INK;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const eyeX = x + side * cell * 0.2,
        eyeY = y - cell * 0.07,
        radius = cell * 0.12;
      if (game.dead) {
        ctx.beginPath();
        ctx.moveTo(eyeX - radius * 0.7, eyeY - radius * 0.7);
        ctx.lineTo(eyeX + radius * 0.7, eyeY + radius * 0.7);
        ctx.moveTo(eyeX + radius * 0.7, eyeY - radius * 0.7);
        ctx.lineTo(eyeX - radius * 0.7, eyeY + radius * 0.7);
        ctx.stroke();
      } else if (view.blink < 0) {
        ctx.beginPath();
        ctx.moveTo(eyeX - radius, eyeY);
        ctx.lineTo(eyeX + radius, eyeY);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(eyeX, eyeY, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(
          eyeX + dir[0] * radius * 0.45,
          eyeY + dir[1] * radius * 0.45,
          radius * 0.5,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.beginPath();
    if (game.dead) ctx.arc(x, y + cell * 0.22, cell * 0.1, Math.PI * 1.15, Math.PI * 1.85);
    else ctx.arc(x, y + cell * 0.08, cell * 0.12, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.restore();
  };

  const drawSnake = progress => {
    const count = game.body.length,
      points = game.body.map((part, i) => {
        const prevPart = game.prev[i] || part;
        return cellCenter(
          prevPart.x + (part.x - prevPart.x) * progress,
          prevPart.y + (part.y - prevPart.y) * progress,
        );
      });
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = INK;
    ctx.lineWidth = view.c * 0.44;
    ctx.stroke();
    ctx.strokeStyle = '#FFD54A';
    ctx.lineWidth = view.c * 0.3;
    ctx.stroke();
    ctx.restore();
    for (let i = count - 1; i >= 0; i--) {
      const [x, y] = points[i],
        w = view.c * (i ? 1.08 - (0.3 * i) / count : 1.3);
      kit.drawBun(
        {
          s: kit.sprites[i % kit.sprites.length],
          x,
          y,
          r: i ? Math.sin(game.t * 4 + i) * 0.06 : 0,
          f: i % 2 ? -1 : 1,
          w,
        },
        1,
        1,
      );
    }
    drawFace(points[0]);
    if (!game.go && !game.dead) {
      const [x, y] = points[0],
        bob = 0.85 + Math.sin(game.t * 6) * 0.12,
        dir = game.dir,
        cell = view.c;
      const tipX = x + dir[0] * cell * 1.05 * bob,
        tipY = y + dir[1] * cell * 1.05 * bob;
      ctx.save();
      ctx.fillStyle = '#FF632C';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(tipX + dir[0] * cell * 0.22, tipY + dir[1] * cell * 0.22);
      ctx.lineTo(
        tipX - dir[0] * cell * 0.12 - dir[1] * cell * 0.2,
        tipY - dir[1] * cell * 0.12 + dir[0] * cell * 0.2,
      );
      ctx.lineTo(
        tipX - dir[0] * cell * 0.12 + dir[1] * cell * 0.2,
        tipY - dir[1] * cell * 0.12 - dir[0] * cell * 0.2,
      );
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  };

  const draw = () => {
    if (!game) return;
    const progress = game.go && !game.dead ? clamp(game.acc * game.speed, 0, 1) : 1,
      rockGlow = kit.colors().rockGlow;
    kit.scenery('felt');
    ctx.save();
    if (game.shake) ctx.translate(random(-1, 1) * 7 * game.shake, random(-1, 1) * 7 * game.shake);
    drawBoard();
    for (const rock of game.rocks) {
      const [x, y] = cellCenter(rock.x, rock.y);
      if (rockGlow) {
        ctx.fillStyle = rockGlow;
        ctx.beginPath();
        ctx.arc(x, y, view.c * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }
      kit.drawBun(
        { s: kit.burnt[(rock.x + rock.y) % kit.burnt.length], x, y, r: 0, f: 1, w: view.c * 1.05 },
        Math.min(1, rock.t * 4),
        1,
      );
      drawSmoke(x, y - view.c * 0.28);
    }
    if (game.food) {
      const [x, y] = cellCenter(game.food.x, game.food.y);
      drawCheese(x, y, view.c, game.food.t);
    }
    if (game.gold) {
      const gold = game.gold,
        [x, y] = cellCenter(gold.x, gold.y);
      if (gold.life > 2 || Math.sin(gold.t * 18) > -0.3)
        kit.drawBun(
          { s: kit.golden[2], x, y, r: Math.sin(gold.t * 3) * 0.15, f: 1, w: view.c * 1.15 },
          Math.min(1, gold.t * 4) * (1 + Math.sin(gold.t * 6) * 0.05),
          1,
        );
      ctx.save();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(
        x,
        y,
        view.c * 0.72,
        -Math.PI / 2,
        -Math.PI / 2 + (Math.PI * 2 * Math.max(0, gold.life)) / 7,
      );
      ctx.stroke();
      ctx.fillStyle = '#FFE680';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        const angle = gold.t * 3 + i * 2.1;
        drawStar(
          x + Math.cos(angle) * view.c * 0.7,
          y + Math.sin(angle) * view.c * 0.5,
          view.c * 0.14,
        );
      }
      ctx.restore();
    }
    drawSnake(progress);
    ctx.restore();
  };

  return {
    start(state) {
      game = state;
      swipe = null;
      view.blink = 2;
      layout();
    },
    update,
    draw,
    effect,
    stop() {
      game = null;
      swipe = null;
    },
    resize() {
      if (game) layout();
    },
    key(key, down) {
      if (down && key in KEY_DIRECTIONS) kit.input('t', KEY_DIRECTIONS[key]);
    },
    down(e) {
      swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    move(e) {
      if (!swipe || swipe.id !== e.pointerId) return;
      const dx = e.clientX - swipe.x,
        dy = e.clientY - swipe.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
      kit.input('t', Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 2) : dy > 0 ? 1 : 0);
      swipe.x = e.clientX;
      swipe.y = e.clientY;
    },
    up(e) {
      if (swipe && swipe.id === e.pointerId) swipe = null;
    },
  };
};
