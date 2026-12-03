window.bmoSpil.slange = kit => {
  const { ctx, snd: sound, R: random, clamp, INK } = kit;
  const DIRECTIONS = {
    ArrowUp: [0, -1],
    w: [0, -1],
    ArrowDown: [0, 1],
    s: [0, 1],
    ArrowLeft: [-1, 0],
    a: [-1, 0],
    ArrowRight: [1, 0],
    d: [1, 0],
  };
  const CHEESE_COLORS = ['#FFD54A', '#FFB43F', '#FFF1B8'];
  let game = null,
    swipe = null;

  const layout = () => {
    const top = kit.top + 10,
      areaWidth = kit.W - 24,
      areaHeight = kit.H - top - 18;
    if (!game.cols) {
      const cellGuess = clamp(Math.min(areaWidth, areaHeight) / 12, 24, 40);
      game.cols = clamp(Math.floor(areaWidth / cellGuess), 10, 22);
      game.rows = clamp(Math.floor(areaHeight / cellGuess), 10, 24);
    }
    game.c = Math.max(8, Math.floor(Math.min(areaWidth / game.cols, areaHeight / game.rows)));
    game.ox = Math.round((kit.W - game.c * game.cols) / 2);
    game.oy = Math.round(top + (areaHeight - game.c * game.rows) / 2);
  };

  const cellCenter = (x, y) => [game.ox + (x + 0.5) * game.c, game.oy + (y + 0.5) * game.c];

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
    return free.length ? free[(Math.random() * free.length) | 0] : null;
  };

  const start = () => {
    game = {
      cols: 0,
      rows: 0,
      c: 30,
      ox: 0,
      oy: 0,
      dir: [1, 0],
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
      done: false,
      shake: 0,
      blink: 2,
      t: 0,
    };
    layout();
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
  };

  const turn = dir => {
    if (!game || game.dead) return;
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
    const [x, y] = cellCenter(game.body[0].x, game.body[0].y);
    game.dead = 0.001;
    game.shake = 1;
    kit.burst(x, y, 22, kit.BREAD, 1.2);
    kit.pop(x, y - game.c, 'Av!');
    sound.av();
  };

  const eat = golden => {
    const item = golden ? game.gold : game.food,
      [x, y] = cellCenter(item.x, item.y);
    game.eaten++;
    game.score += golden ? 5 : 1;
    kit.score(game.score);
    game.grow += golden ? 2 : 1;
    game.speed = Math.min(13, 6 + game.eaten * 0.2);
    kit.burst(x, y, golden ? 24 : 12, golden ? kit.GOLD : CHEESE_COLORS, golden ? 1.2 : 0.8);
    kit.pop(x, y - game.c * 0.6, golden ? '+5' : '+1', golden ? '#C98A00' : '#E0501D');
    if (golden) {
      sound.gold();
      game.gold = null;
      return;
    }
    sound.crunch();
    if (game.eaten >= 5 && game.eaten % 4 === 1 && game.rocks.length < game.max) {
      const rock = randomFreeCell(3, true);
      if (rock) game.rocks.push(rock);
    }
    if (!game.gold && game.eaten >= 3 && Math.random() < 0.2) {
      game.gold = randomFreeCell(3, false);
      if (game.gold) game.gold.life = 7;
    }
    game.food = randomFreeCell(1, false);
    if (!game.food) {
      game.dead = 0.001;
      kit.pop(kit.W / 2, kit.H * 0.4, 'Fuld plade!');
      sound.combo();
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

  const update = dt => {
    if (!game) return;
    game.t += dt;
    game.shake = Math.max(0, game.shake - dt * 2.5);
    game.blink -= dt;
    if (game.blink < -0.14) game.blink = random(2, 4.5);
    if (game.food) game.food.t += dt;
    for (const rock of game.rocks) rock.t += dt;
    if (game.gold) {
      game.gold.t += dt;
      game.gold.life -= dt;
      if (game.gold.life <= 0) {
        const [x, y] = cellCenter(game.gold.x, game.gold.y);
        kit.burst(x, y, 10, kit.GOLD, 0.6);
        game.gold = null;
      }
    }
    if (game.dead) {
      game.dead += dt;
      if (game.dead > 0.9 && !game.done) {
        game.done = true;
        kit.end();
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

  const drawBoard = () => {
    const { c: cell, ox: offsetX, oy: offsetY, cols, rows } = game,
      w = cell * cols,
      h = cell * rows,
      corner = Math.min(18, cell * 0.6);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(offsetX + 5, offsetY + 5, w, h, corner);
    ctx.fill();
    ctx.fillStyle = '#FFF9EE';
    ctx.beginPath();
    ctx.roundRect(offsetX, offsetY, w, h, corner);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#F5E9D3';
    for (let y = 0; y < rows; y++)
      for (let x = y & 1; x < cols; x += 2)
        ctx.fillRect(offsetX + x * cell, offsetY + y * cell, cell, cell);
    ctx.restore();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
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
      const startX = x + side * game.c * 0.14;
      ctx.beginPath();
      ctx.moveTo(startX, y);
      for (let j = 1; j <= 5; j++)
        ctx.lineTo(startX + Math.sin(kit.now * 0.006 + j + side) * 2.5, y - j * game.c * 0.09);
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
    const cell = game.c,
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
      } else if (game.blink < 0) {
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
    ctx.lineWidth = game.c * 0.44;
    ctx.stroke();
    ctx.strokeStyle = '#FFD54A';
    ctx.lineWidth = game.c * 0.3;
    ctx.stroke();
    ctx.restore();
    for (let i = count - 1; i >= 0; i--) {
      const [x, y] = points[i],
        w = game.c * (i ? 1.08 - (0.3 * i) / count : 1.3);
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
        cell = game.c;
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
    const progress = game.go && !game.dead ? clamp(game.acc * game.speed, 0, 1) : 1;
    ctx.save();
    if (game.shake) ctx.translate(random(-1, 1) * 7 * game.shake, random(-1, 1) * 7 * game.shake);
    drawBoard();
    for (const rock of game.rocks) {
      const [x, y] = cellCenter(rock.x, rock.y);
      kit.drawBun(
        { s: kit.burnt[(rock.x + rock.y) % kit.burnt.length], x, y, r: 0, f: 1, w: game.c * 1.05 },
        Math.min(1, rock.t * 4),
        1,
      );
      drawSmoke(x, y - game.c * 0.28);
    }
    if (game.food) {
      const [x, y] = cellCenter(game.food.x, game.food.y);
      drawCheese(x, y, game.c, game.food.t);
    }
    if (game.gold) {
      const gold = game.gold,
        [x, y] = cellCenter(gold.x, gold.y);
      if (gold.life > 2 || Math.sin(gold.t * 18) > -0.3)
        kit.drawBun(
          { s: kit.golden[2], x, y, r: Math.sin(gold.t * 3) * 0.15, f: 1, w: game.c * 1.15 },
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
        game.c * 0.72,
        -Math.PI / 2,
        -Math.PI / 2 + (Math.PI * 2 * Math.max(0, gold.life)) / 7,
      );
      ctx.stroke();
      ctx.fillStyle = '#FFE680';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        const angle = gold.t * 3 + i * 2.1;
        drawStar(
          x + Math.cos(angle) * game.c * 0.7,
          y + Math.sin(angle) * game.c * 0.5,
          game.c * 0.14,
        );
      }
      ctx.restore();
    }
    drawSnake(progress);
    ctx.restore();
  };

  return {
    start,
    update,
    draw,
    stop() {
      game = null;
      swipe = null;
    },
    resize() {
      if (game) layout();
    },
    key(key) {
      const dir = DIRECTIONS[key];
      if (dir) turn(dir);
    },
    down(e) {
      swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    move(e) {
      if (!swipe || swipe.id !== e.pointerId) return;
      const dx = e.clientX - swipe.x,
        dy = e.clientY - swipe.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
      turn(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
      swipe.x = e.clientX;
      swipe.y = e.clientY;
    },
    up(e) {
      if (swipe && swipe.id === e.pointerId) swipe = null;
    },
  };
};
