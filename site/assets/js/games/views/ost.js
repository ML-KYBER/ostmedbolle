window.bmoSpil.ost = (kit, sim) => {
  if (!sim) return location.reload();
  const { ctx, snd: sound, clamp, INK } = kit;
  const { BASE_WIDTH, SLICE_HEIGHT } = sim,
    COLORS = ['#FFD54A', '#FFC23D', '#FFE07A', '#FFB43F'],
    CRUMB_COLORS = ['#FFD54A', '#FFB43F', '#FFF1B8'];
  let game = null;
  const view = { cam: 0, z: 1, sc: 1, base: 0, rings: [] };

  const fitView = () => {
    view.sc = clamp(Math.min(kit.W / 480, (kit.H - kit.top) / 640), 0.55, 1.6);
    view.base = kit.H - Math.max(130, kit.H * 0.21);
  };
  const toScreenX = x => kit.W / 2 + x * view.sc * view.z;
  const toScreenY = y => view.base - (y - view.cam) * view.sc * view.z;

  const effect = (name, a, b, c, d) => {
    if (name === 'miss') {
      kit.pop(toScreenX(a), toScreenY(b + SLICE_HEIGHT) - 20, 'Øv!');
      sound.av();
    } else if (name === 'perfect') {
      view.rings.push({ x: a, w: b, y: c, t: 0 });
      kit.pop(
        toScreenX(a),
        toScreenY(c + SLICE_HEIGHT) - 24,
        d > 1 ? `Perfekt ×${d}` : 'Perfekt!',
        '#C98A00',
      );
      [660, 880, 1100].forEach((freq, i) =>
        sound.tone('triangle', freq + d * 40, freq + d * 40, 0.12, 0.16, i * 0.05),
      );
    } else if (name === 'cut') {
      kit.burst(toScreenX(a), toScreenY(b + SLICE_HEIGHT / 2), 8, CRUMB_COLORS, 0.6);
      sound.plop(0.35);
    } else if (name === 'milestone') {
      kit.pop(kit.W / 2, kit.top + 70, `${a} skiver!`);
      sound.combo();
    }
  };

  const update = dt => {
    if (!game) return;
    const count = game.layers.length;
    for (const ring of view.rings) ring.t += dt;
    view.rings = view.rings.filter(ring => ring.t < 0.5);
    let zoomTarget = 1,
      camTarget = Math.max(
        0,
        count * SLICE_HEIGHT - (view.base - (kit.top + (kit.H - kit.top) * 0.32)) / view.sc,
      );
    if (game.dead) {
      zoomTarget = Math.min(
        1,
        (view.base - kit.top - 50) / (((count - 1) * SLICE_HEIGHT + 60) * view.sc),
      );
      camTarget = 0;
    }
    view.z += (zoomTarget - view.z) * Math.min(1, dt * 3);
    view.cam += (camTarget - view.cam) * Math.min(1, dt * (game.dead ? 3 : 6));
  };

  const drawSlice = (x, y, w, color, holes, angle, squash) => {
    const scale = view.sc * view.z,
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
    const scale = view.sc * view.z,
      w = BASE_WIDTH * scale,
      h = 40 * scale,
      x = toScreenX(0),
      y = toScreenY(0),
      plateWidth = w * 1.5,
      plateHeight = plateWidth * 0.2;
    kit.table(y + h + plateHeight * 0.4);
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
    ctx.font = `400 ${Math.round(22 * Math.max(0.8, view.sc * view.z))}px "Caveat Brush", cursive`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 2;
    for (let mark = 10; mark <= count + 5; mark += 10) {
      const y = toScreenY(mark * SLICE_HEIGHT);
      if (y < -20 || y > kit.H + 20) continue;
      ctx.setLineDash([6, 8]);
      ctx.strokeStyle = kit.colors().mark;
      ctx.beginPath();
      ctx.moveTo(toScreenX(-BASE_WIDTH * 1.1), y);
      ctx.lineTo(toScreenX(BASE_WIDTH * 1.1), y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = kit.colors().markText;
      ctx.fillText(String(mark), Math.max(10, toScreenX(-BASE_WIDTH * 1.1)), y - 4);
    }
    ctx.restore();
  };

  const draw = () => {
    if (!game) return;
    const count = game.layers.length;
    kit.risingKitchen(view.cam * view.sc * view.z * 0.5);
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
      drawSlice(layer.x, y, layer.w, COLORS[layer.col], layer.holes, 0, layer.sq);
    }
    if (game.act)
      drawSlice(
        game.act.x,
        (count - 1) * SLICE_HEIGHT,
        game.act.w,
        COLORS[game.act.col],
        game.act.holes,
        0,
        0,
      );
    for (const piece of game.fall)
      drawSlice(piece.x, piece.y, piece.w, COLORS[piece.col], piece.holes, piece.r, 0);
    const scale = view.sc * view.z;
    for (const ring of view.rings) {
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
    start(state) {
      game = state;
      view.cam = 0;
      view.z = 1;
      view.rings = [];
      fitView();
    },
    update,
    draw,
    effect,
    stop() {
      game = null;
    },
    resize() {
      if (game) fitView();
    },
    down() {
      kit.input('d');
    },
    key(key, down) {
      if (down && (key === ' ' || key === 'Enter' || key === 'ArrowDown' || key === 's'))
        kit.input('d');
    },
  };
};
