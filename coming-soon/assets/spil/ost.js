window.bmoSpil.ost = k => {
  const { ctx, snd, R, clamp, INK } = k;
  const BW = 200,
    SH = 26,
    RANGE = 120,
    PERF = 6,
    COLS = ['#FFD54A', '#FFC23D', '#FFE07A', '#FFB43F'],
    CRUMB = ['#FFD54A', '#FFB43F', '#FFF1B8'];
  let S = null;

  const holes = () =>
    [
      [-0.3, R(-0.2, 0.15), R(3, 5)],
      [R(0, 0.12), R(-0.1, 0.25), R(2.5, 4)],
      [R(0.28, 0.36), R(-0.25, 0.05), R(2, 3.5)],
    ].map(([fx, fy, r]) => ({ x: fx * BW, y: fy * SH, r }));

  const view = () => {
    S.sc = clamp(Math.min(k.W / 480, (k.H - k.top) / 640), 0.55, 1.6);
    S.base = k.H - Math.max(84, k.H * 0.13);
  };
  const sx = x => k.W / 2 + x * S.sc * S.z;
  const sy = y => S.base - (y - S.cam) * S.sc * S.z;

  const next = () => {
    const t = S.layers[S.layers.length - 1],
      from = S.layers.length % 2 ? -1 : 1;
    S.act = { x: from * RANGE, w: t.w, col: COLS[S.layers.length % COLS.length], holes: holes() };
    S.dir = -from;
  };

  const start = () => {
    S = {
      layers: [{ x: 0, w: BW }],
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
    view();
    next();
  };

  const drop = () => {
    if (!S || S.dead || !S.act || S.lock > 0) return;
    S.lock = 0.15;
    const a = S.act,
      t = S.layers[S.layers.length - 1],
      y0 = (S.layers.length - 1) * SH,
      d = a.x - t.x;
    const left = Math.max(a.x - a.w / 2, t.x - t.w / 2),
      right = Math.min(a.x + a.w / 2, t.x + t.w / 2);
    if (right - left <= 0) {
      S.fall.push({ ...a, y: y0, vy: 0, vx: S.dir * 60, r: 0, vr: S.dir * R(1, 2) });
      S.act = null;
      S.dead = 0.001;
      k.pop(sx(a.x), sy(y0 + SH) - 20, 'Øv!');
      snd.av();
      return;
    }
    let pts = 1;
    if (Math.abs(d) <= PERF) {
      a.x = t.x;
      S.perf++;
      pts = 2;
      if (S.perf >= 3) a.w = Math.min(BW, a.w + 8);
      S.rings.push({ x: a.x, w: a.w, y: y0, t: 0 });
      k.pop(sx(a.x), sy(y0 + SH) - 24, S.perf > 1 ? `Perfekt ×${S.perf}` : 'Perfekt!', '#C98A00');
      [660, 880, 1100].forEach((f, i) =>
        snd.tone('triangle', f + S.perf * 40, f + S.perf * 40, 0.12, 0.16, i * 0.05),
      );
    } else {
      S.perf = 0;
      const cutL = d < 0,
        cw = Math.abs(d),
        cx = cutL ? left - cw / 2 : right + cw / 2,
        nx = (left + right) / 2;
      S.fall.push({
        x: cx,
        w: cw,
        y: y0,
        col: a.col,
        holes: a.holes.map(h => ({ ...h, x: h.x + a.x - cx })),
        vy: 0,
        vx: (cutL ? -1 : 1) * R(30, 70),
        r: 0,
        vr: (cutL ? -1 : 1) * R(1.5, 3),
      });
      a.holes = a.holes.map(h => ({ ...h, x: h.x + a.x - nx }));
      a.x = nx;
      a.w = right - left;
      k.burst(sx(cutL ? left : right), sy(y0 + SH / 2), 8, CRUMB, 0.6);
      snd.plop(0.35);
    }
    S.layers.push({ x: a.x, w: a.w, col: a.col, holes: a.holes, sq: 1 });
    S.score += pts;
    k.score(S.score);
    const n = S.layers.length - 1;
    if (n % 10 === 0) {
      k.pop(k.W / 2, k.top + 70, `${n} skiver!`);
      snd.combo();
    }
    S.speed = Math.min(380, 150 + n * 6);
    next();
  };

  const update = dt => {
    if (!S) return;
    S.lock -= dt;
    const n = S.layers.length;
    if (S.act) {
      const a = S.act;
      a.x += S.dir * S.speed * dt;
      if (a.x > RANGE) {
        a.x = RANGE;
        S.dir = -1;
      } else if (a.x < -RANGE) {
        a.x = -RANGE;
        S.dir = 1;
      }
    }
    for (const L of S.layers) if (L.sq) L.sq = Math.max(0, L.sq - dt * 6);
    for (const f of S.fall) {
      f.vy -= 1100 * dt;
      f.y += f.vy * dt;
      f.x += f.vx * dt;
      f.r += f.vr * dt;
    }
    S.fall = S.fall.filter(f => sy(f.y) < k.H + 200);
    for (const r of S.rings) r.t += dt;
    S.rings = S.rings.filter(r => r.t < 0.5);
    let zt = 1,
      ct = Math.max(0, n * SH - (S.base - (k.top + (k.H - k.top) * 0.32)) / S.sc);
    if (S.dead) {
      S.dead += dt;
      zt = Math.min(1, (S.base - k.top - 50) / (((n - 1) * SH + 60) * S.sc));
      ct = 0;
      if (S.dead > 1.9 && !S.done) {
        S.done = true;
        k.end();
      }
    }
    S.z += (zt - S.z) * Math.min(1, dt * 3);
    S.cam += (ct - S.cam) * Math.min(1, dt * (S.dead ? 3 : 6));
  };

  const slice = (x, y, w, col, hs, r, sq) => {
    const s = S.sc * S.z,
      pw = w * s,
      ph = SH * s,
      p = new Path2D();
    ctx.save();
    ctx.translate(sx(x), sy(y + SH / 2) + (sq ? ph * 0.1 * sq : 0));
    ctx.rotate(r);
    if (sq) ctx.scale(1 + 0.05 * sq, 1 - 0.2 * sq);
    p.roundRect(-pw / 2, -ph / 2, pw, ph, Math.min(ph * 0.35, pw / 2, 8));
    ctx.fillStyle = col;
    ctx.fill(p);
    ctx.save();
    ctx.clip(p);
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(-pw / 2, -ph / 2, pw, ph * 0.24);
    ctx.fillStyle = 'rgba(201,138,0,.38)';
    for (const h of hs) {
      ctx.beginPath();
      ctx.ellipse(h.x * s, h.y * s, h.r * s * 1.25, h.r * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke(p);
    ctx.restore();
  };

  const base = () => {
    const s = S.sc * S.z,
      w = BW * s,
      h = 40 * s,
      x = sx(0),
      y = sy(0),
      pw = w * 1.5,
      ph = pw * 0.2;
    ctx.save();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = INK;
    for (const [dy, rx, ry, col, line] of [
      [h + ph * 0.25, pw / 2, ph / 2, '#E3D6BD', true],
      [h + ph * 0.05, pw / 2, ph / 2, '#FFF9EE', true],
      [h + ph * 0.05, pw * 0.32, ph * 0.28, '#EFE5D2', false],
    ]) {
      ctx.beginPath();
      ctx.ellipse(x, y + dy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      if (line) ctx.stroke();
    }
    const b = new Path2D();
    b.roundRect(x - w / 2, y, w, h, [5 * s, 5 * s, h * 0.95, h * 0.95]);
    ctx.fillStyle = '#C98443';
    ctx.fill(b);
    ctx.save();
    ctx.clip(b);
    ctx.fillStyle = '#F3D9A4';
    ctx.fillRect(x - w / 2, y, w, h * 0.3);
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.beginPath();
    ctx.ellipse(x - w * 0.18, y + h * 0.6, w * 0.16, h * 0.14, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.stroke(b);
    ctx.restore();
  };

  const marks = n => {
    ctx.save();
    ctx.font = `400 ${Math.round(22 * Math.max(0.8, S.sc * S.z))}px "Caveat Brush", cursive`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 2;
    for (let m = 10; m <= n + 10; m += 10) {
      const y = sy(m * SH);
      if (y < -20 || y > k.H + 20) continue;
      ctx.setLineDash([6, 8]);
      ctx.strokeStyle = 'rgba(43,29,20,.2)';
      ctx.beginPath();
      ctx.moveTo(sx(-BW * 1.1), y);
      ctx.lineTo(sx(BW * 1.1), y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(43,29,20,.45)';
      ctx.fillText(String(m), Math.max(10, sx(-BW * 1.1)), y - 4);
    }
    ctx.restore();
  };

  const draw = () => {
    if (!S) return;
    const n = S.layers.length;
    marks(n - 1);
    base();
    for (let i = 1; i < n; i++) {
      const L = S.layers[i],
        y = (i - 1) * SH;
      if (sy(y) < -SH * 2 || sy(y + SH) > k.H + SH * 2) continue;
      slice(L.x, y, L.w, L.col, L.holes, 0, L.sq);
    }
    if (S.act) slice(S.act.x, (n - 1) * SH, S.act.w, S.act.col, S.act.holes, 0, 0);
    for (const f of S.fall) slice(f.x, f.y, f.w, f.col, f.holes, f.r, 0);
    const s = S.sc * S.z;
    for (const r of S.rings) {
      const g = r.t * 40 * s;
      ctx.save();
      ctx.strokeStyle = `rgba(232,162,26,${(1 - r.t / 0.5).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(
        sx(r.x) - (r.w * s) / 2 - g,
        sy(r.y + SH) - g,
        r.w * s + g * 2,
        SH * s + g * 2,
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
      S = null;
    },
    resize() {
      if (S) view();
    },
    down() {
      drop();
    },
    key(kk) {
      if (kk === ' ' || kk === 'Enter' || kk === 'ArrowDown' || kk === 's') drop();
    },
  };
};
