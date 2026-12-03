window.bmoSpil.ost = kit => {
  const { ctx, snd: sound, R: random, clamp, INK } = kit;
  const BASE_WIDTH = 200,
    SLICE_HEIGHT = 26,
    RANGE = 120,
    PERFECT_RANGE = 6,
    COLORS = ['#FFD54A', '#FFC23D', '#FFE07A', '#FFB43F'],
    CRUMB_COLORS = ['#FFD54A', '#FFB43F', '#FFF1B8'];
  let game = null;

  const randomHoles = () =>
    [
      [-0.3, random(-0.2, 0.15), random(3, 5)],
      [random(0, 0.12), random(-0.1, 0.25), random(2.5, 4)],
      [random(0.28, 0.36), random(-0.25, 0.05), random(2, 3.5)],
    ].map(([fracX, fracY, radius]) => ({
      x: fracX * BASE_WIDTH,
      y: fracY * SLICE_HEIGHT,
      r: radius,
    }));

  const fitView = () => {
    game.sc = clamp(Math.min(kit.W / 480, (kit.H - kit.top) / 640), 0.55, 1.6);
    game.base = kit.H - Math.max(84, kit.H * 0.13);
  };
  const toScreenX = x => kit.W / 2 + x * game.sc * game.z;
  const toScreenY = y => game.base - (y - game.cam) * game.sc * game.z;

  const nextSlice = () => {
    const topLayer = game.layers[game.layers.length - 1],
      side = game.layers.length % 2 ? -1 : 1;
    game.act = {
      x: side * RANGE,
      w: topLayer.w,
      col: COLORS[game.layers.length % COLORS.length],
      holes: randomHoles(),
    };
    game.dir = -side;
  };

  const start = () => {
    game = {
      layers: [{ x: 0, w: BASE_WIDTH }],
      act: null,
      dir: 1,
      speed: 150,
      cam: 0,
      z: 1,
      fall: [],
      rings: [],
      perf: 0,
      score: 0,
      dead: 0,
      done: false,
      lock: 0,
      sc: 1,
      base: 0,
    };
    fitView();
    nextSlice();
  };

  const dropSlice = () => {
    if (!game || game.dead || !game.act || game.lock > 0) return;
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
        vr: game.dir * random(1, 2),
      });
      game.act = null;
      game.dead = 0.001;
      kit.pop(toScreenX(active.x), toScreenY(baseY + SLICE_HEIGHT) - 20, 'Øv!');
      sound.av();
      return;
    }
    let points = 1;
    if (Math.abs(offset) <= PERFECT_RANGE) {
      active.x = topLayer.x;
      game.perf++;
      points = 2;
      if (game.perf >= 3) active.w = Math.min(BASE_WIDTH, active.w + 8);
      game.rings.push({ x: active.x, w: active.w, y: baseY, t: 0 });
      kit.pop(
        toScreenX(active.x),
        toScreenY(baseY + SLICE_HEIGHT) - 24,
        game.perf > 1 ? `Perfekt ×${game.perf}` : 'Perfekt!',
        '#C98A00',
      );
      [660, 880, 1100].forEach((freq, i) =>
        sound.tone('triangle', freq + game.perf * 40, freq + game.perf * 40, 0.12, 0.16, i * 0.05),
      );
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
        vx: (cutLeft ? -1 : 1) * random(30, 70),
        r: 0,
        vr: (cutLeft ? -1 : 1) * random(1.5, 3),
      });
      active.holes = active.holes.map(hole => ({ ...hole, x: hole.x + active.x - newX }));
      active.x = newX;
      active.w = right - left;
      kit.burst(
        toScreenX(cutLeft ? left : right),
        toScreenY(baseY + SLICE_HEIGHT / 2),
        8,
        CRUMB_COLORS,
        0.6,
      );
      sound.plop(0.35);
    }
    game.layers.push({ x: active.x, w: active.w, col: active.col, holes: active.holes, sq: 1 });
    game.score += points;
    kit.score(game.score);
    const count = game.layers.length - 1;
    if (count % 10 === 0) {
      kit.pop(kit.W / 2, kit.top + 70, `${count} skiver!`);
      sound.combo();
    }
    game.speed = Math.min(380, 150 + count * 6);
    nextSlice();
  };

  const update = dt => {
    if (!game) return;
    game.lock -= dt;
    const count = game.layers.length;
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
      piece.vy -= 1100 * dt;
      piece.y += piece.vy * dt;
      piece.x += piece.vx * dt;
      piece.r += piece.vr * dt;
    }
    game.fall = game.fall.filter(piece => toScreenY(piece.y) < kit.H + 200);
    for (const ring of game.rings) ring.t += dt;
    game.rings = game.rings.filter(ring => ring.t < 0.5);
    let zoomTarget = 1,
      camTarget = Math.max(
        0,
        count * SLICE_HEIGHT - (game.base - (kit.top + (kit.H - kit.top) * 0.32)) / game.sc,
      );
    if (game.dead) {
      game.dead += dt;
      zoomTarget = Math.min(
        1,
        (game.base - kit.top - 50) / (((count - 1) * SLICE_HEIGHT + 60) * game.sc),
      );
      camTarget = 0;
      if (game.dead > 1.9 && !game.done) {
        game.done = true;
        kit.end();
      }
    }
    game.z += (zoomTarget - game.z) * Math.min(1, dt * 3);
    game.cam += (camTarget - game.cam) * Math.min(1, dt * (game.dead ? 3 : 6));
  };

  const drawSlice = (x, y, w, color, holes, angle, squash) => {
    const scale = game.sc * game.z,
      pixelWidth = w * scale,
      pixelHeight = SLICE_HEIGHT * scale,
      path = new Path2D();
    ctx.save();
    ctx.translate(
      toScreenX(x),
      toScreenY(y + SLICE_HEIGHT / 2) + (squash ? pixelHeight * 0.1 * squash : 0),
    );
    ctx.rotate(angle);
    if (squash) ctx.scale(1 + 0.05 * squash, 1 - 0.2 * squash);
    path.roundRect(
      -pixelWidth / 2,
      -pixelHeight / 2,
      pixelWidth,
      pixelHeight,
      Math.min(pixelHeight * 0.35, pixelWidth / 2, 8),
    );
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.save();
    ctx.clip(path);
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(-pixelWidth / 2, -pixelHeight / 2, pixelWidth, pixelHeight * 0.24);
    ctx.fillStyle = 'rgba(201,138,0,.38)';
    for (const hole of holes) {
      ctx.beginPath();
      ctx.ellipse(
        hole.x * scale,
        hole.y * scale,
        hole.r * scale * 1.25,
        hole.r * scale,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.restore();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke(path);
    ctx.restore();
  };

  const drawBase = () => {
    const scale = game.sc * game.z,
      w = BASE_WIDTH * scale,
      h = 40 * scale,
      x = toScreenX(0),
      y = toScreenY(0),
      plateWidth = w * 1.5,
      plateHeight = plateWidth * 0.2;
    ctx.save();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = INK;
    for (const [dy, rx, ry, color, outlined] of [
      [h + plateHeight * 0.25, plateWidth / 2, plateHeight / 2, '#E3D6BD', true],
      [h + plateHeight * 0.05, plateWidth / 2, plateHeight / 2, '#FFF9EE', true],
      [h + plateHeight * 0.05, plateWidth * 0.32, plateHeight * 0.28, '#EFE5D2', false],
    ]) {
      ctx.beginPath();
      ctx.ellipse(x, y + dy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      if (outlined) ctx.stroke();
    }
    const bunPath = new Path2D();
    bunPath.roundRect(x - w / 2, y, w, h, [5 * scale, 5 * scale, h * 0.95, h * 0.95]);
    ctx.fillStyle = '#C98443';
    ctx.fill(bunPath);
    ctx.save();
    ctx.clip(bunPath);
    ctx.fillStyle = '#F3D9A4';
    ctx.fillRect(x - w / 2, y, w, h * 0.3);
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.beginPath();
    ctx.ellipse(x - w * 0.18, y + h * 0.6, w * 0.16, h * 0.14, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.stroke(bunPath);
    ctx.restore();
  };

  const drawMarks = count => {
    ctx.save();
    ctx.font = `400 ${Math.round(22 * Math.max(0.8, game.sc * game.z))}px "Caveat Brush", cursive`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 2;
    for (let mark = 10; mark <= count + 10; mark += 10) {
      const y = toScreenY(mark * SLICE_HEIGHT);
      if (y < -20 || y > kit.H + 20) continue;
      ctx.setLineDash([6, 8]);
      ctx.strokeStyle = 'rgba(43,29,20,.2)';
      ctx.beginPath();
      ctx.moveTo(toScreenX(-BASE_WIDTH * 1.1), y);
      ctx.lineTo(toScreenX(BASE_WIDTH * 1.1), y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(43,29,20,.45)';
      ctx.fillText(String(mark), Math.max(10, toScreenX(-BASE_WIDTH * 1.1)), y - 4);
    }
    ctx.restore();
  };

  const draw = () => {
    if (!game) return;
    const count = game.layers.length;
    drawMarks(count - 1);
    drawBase();
    for (let i = 1; i < count; i++) {
      const layer = game.layers[i],
        y = (i - 1) * SLICE_HEIGHT;
      if (
        toScreenY(y) < -SLICE_HEIGHT * 2 ||
        toScreenY(y + SLICE_HEIGHT) > kit.H + SLICE_HEIGHT * 2
      )
        continue;
      drawSlice(layer.x, y, layer.w, layer.col, layer.holes, 0, layer.sq);
    }
    if (game.act)
      drawSlice(
        game.act.x,
        (count - 1) * SLICE_HEIGHT,
        game.act.w,
        game.act.col,
        game.act.holes,
        0,
        0,
      );
    for (const piece of game.fall)
      drawSlice(piece.x, piece.y, piece.w, piece.col, piece.holes, piece.r, 0);
    const scale = game.sc * game.z;
    for (const ring of game.rings) {
      const grow = ring.t * 40 * scale;
      ctx.save();
      ctx.strokeStyle = `rgba(232,162,26,${(1 - ring.t / 0.5).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(
        toScreenX(ring.x) - (ring.w * scale) / 2 - grow,
        toScreenY(ring.y + SLICE_HEIGHT) - grow,
        ring.w * scale + grow * 2,
        SLICE_HEIGHT * scale + grow * 2,
        10,
      );
      ctx.stroke();
      ctx.restore();
    }
  };

  return {
    start,
    update,
    draw,
    stop() {
      game = null;
    },
    resize() {
      if (game) fitView();
    },
    down() {
      dropSlice();
    },
    key(key) {
      if (key === ' ' || key === 'Enter' || key === 'ArrowDown' || key === 's') dropSlice();
    },
  };
};
