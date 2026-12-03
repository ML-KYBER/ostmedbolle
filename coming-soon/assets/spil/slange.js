window.bmoSpil.slange = k => {
  const { ctx, snd, R, clamp, INK } = k;
  const DIRS = {
    ArrowUp: [0, -1],
    w: [0, -1],
    ArrowDown: [0, 1],
    s: [0, 1],
    ArrowLeft: [-1, 0],
    a: [-1, 0],
    ArrowRight: [1, 0],
    d: [1, 0],
  };
  const CHEESE = ['#FFD54A', '#FFB43F', '#FFF1B8'];
  let S = null,
    swipe = null;

  const layout = () => {
    const top = k.top + 10,
      aw = k.W - 24,
      ah = k.H - top - 18;
    if (!S.cols) {
      const c0 = clamp(Math.min(aw, ah) / 12, 24, 40);
      S.cols = clamp(Math.floor(aw / c0), 10, 22);
      S.rows = clamp(Math.floor(ah / c0), 10, 24);
    }
    S.c = Math.max(8, Math.floor(Math.min(aw / S.cols, ah / S.rows)));
    S.ox = Math.round((k.W - S.c * S.cols) / 2);
    S.oy = Math.round(top + (ah - S.c * S.rows) / 2);
  };

  const at = (x, y) => [S.ox + (x + 0.5) * S.c, S.oy + (y + 0.5) * S.c];

  const place = (near, ahead) => {
    const taken = new Set(),
      h = S.body[0],
      out = [];
    for (const p of [...S.body, ...S.rocks, S.food, S.gold]) if (p) taken.add(p.x + p.y * S.cols);
    for (let i = 0; i < S.cols * S.rows; i++) {
      if (taken.has(i)) continue;
      const x = i % S.cols,
        y = (i / S.cols) | 0;
      if (Math.abs(x - h.x) + Math.abs(y - h.y) <= near) continue;
      if (
        ahead &&
        ((S.dir[0] && y === h.y && (x - h.x) * S.dir[0] > 0) ||
          (S.dir[1] && x === h.x && (y - h.y) * S.dir[1] > 0))
      )
        continue;
      out.push({ x, y, t: 0 });
    }
    return out.length ? out[(Math.random() * out.length) | 0] : null;
  };

  const start = () => {
    S = {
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
    const hx = S.cols >> 1,
      hy = S.rows >> 1;
    S.body = [
      { x: hx, y: hy },
      { x: hx - 1, y: hy },
      { x: hx - 2, y: hy },
    ];
    S.prev = S.body.map(p => ({ ...p }));
    S.max = Math.floor((S.cols * S.rows) / 45);
    S.food = place(2, false);
  };

  const turn = d => {
    if (!S || S.dead) return;
    if (!S.go) {
      const h = S.body[0],
        n = S.body[1];
      if (h.x + d[0] === n.x && h.y + d[1] === n.y) {
        S.body.reverse();
        S.prev = S.body.map(p => ({ ...p }));
      }
      S.dir = d;
      S.go = true;
      S.acc = 0;
      return;
    }
    const last = S.queue.length ? S.queue[S.queue.length - 1] : S.dir;
    if ((d[0] === -last[0] && d[1] === -last[1]) || (d[0] === last[0] && d[1] === last[1])) return;
    if (S.queue.length < 3) S.queue.push(d);
  };

  const die = () => {
    const [x, y] = at(S.body[0].x, S.body[0].y);
    S.dead = 0.001;
    S.shake = 1;
    k.burst(x, y, 22, k.BREAD, 1.2);
    k.pop(x, y - S.c, 'Av!');
    snd.av();
  };

  const eat = g => {
    const it = g ? S.gold : S.food,
      [x, y] = at(it.x, it.y);
    S.eaten++;
    S.score += g ? 5 : 1;
    k.score(S.score);
    S.grow += g ? 2 : 1;
    S.speed = Math.min(13, 6 + S.eaten * 0.2);
    k.burst(x, y, g ? 24 : 12, g ? k.GOLD : CHEESE, g ? 1.2 : 0.8);
    k.pop(x, y - S.c * 0.6, g ? '+5' : '+1', g ? '#C98A00' : '#E0501D');
    if (g) {
      snd.gold();
      S.gold = null;
      return;
    }
    snd.crunch();
    if (S.eaten >= 5 && S.eaten % 4 === 1 && S.rocks.length < S.max) {
      const r = place(3, true);
      if (r) S.rocks.push(r);
    }
    if (!S.gold && S.eaten >= 3 && Math.random() < 0.2) {
      S.gold = place(3, false);
      if (S.gold) S.gold.life = 7;
    }
    S.food = place(1, false);
    if (!S.food) {
      S.dead = 0.001;
      k.pop(k.W / 2, k.H * 0.4, 'Fuld plade!');
      snd.combo();
    }
  };

  const tick = () => {
    if (S.queue.length) S.dir = S.queue.shift();
    const h = S.body[0],
      n = { x: h.x + S.dir[0], y: h.y + S.dir[1] };
    S.prev = S.body.map(p => ({ ...p }));
    const tail = S.grow === 0 ? S.body.length - 1 : -1;
    if (
      n.x < 0 ||
      n.y < 0 ||
      n.x >= S.cols ||
      n.y >= S.rows ||
      S.body.some((p, i) => i !== tail && p.x === n.x && p.y === n.y) ||
      S.rocks.some(p => p.x === n.x && p.y === n.y)
    )
      return die();
    S.body.unshift(n);
    if (S.grow > 0) S.grow--;
    else S.body.pop();
    if (S.food && n.x === S.food.x && n.y === S.food.y) eat(false);
    else if (S.gold && n.x === S.gold.x && n.y === S.gold.y) eat(true);
  };

  const update = dt => {
    if (!S) return;
    S.t += dt;
    S.shake = Math.max(0, S.shake - dt * 2.5);
    S.blink -= dt;
    if (S.blink < -0.14) S.blink = R(2, 4.5);
    if (S.food) S.food.t += dt;
    for (const r of S.rocks) r.t += dt;
    if (S.gold) {
      S.gold.t += dt;
      S.gold.life -= dt;
      if (S.gold.life <= 0) {
        const [x, y] = at(S.gold.x, S.gold.y);
        k.burst(x, y, 10, k.GOLD, 0.6);
        S.gold = null;
      }
    }
    if (S.dead) {
      S.dead += dt;
      if (S.dead > 0.9 && !S.done) {
        S.done = true;
        k.end();
      }
      return;
    }
    if (!S.go) return;
    S.acc += dt;
    while (S.acc >= 1 / S.speed && !S.dead) {
      S.acc -= 1 / S.speed;
      tick();
    }
  };

  const board = () => {
    const { c, ox, oy, cols, rows } = S,
      w = c * cols,
      h = c * rows,
      rr = Math.min(18, c * 0.6);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(ox + 5, oy + 5, w, h, rr);
    ctx.fill();
    ctx.fillStyle = '#FFF9EE';
    ctx.beginPath();
    ctx.roundRect(ox, oy, w, h, rr);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#F5E9D3';
    for (let y = 0; y < rows; y++)
      for (let x = y & 1; x < cols; x += 2) ctx.fillRect(ox + x * c, oy + y * c, c, c);
    ctx.restore();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.roundRect(ox, oy, w, h, rr);
    ctx.stroke();
  };

  const wedge = (x, y, c, t) => {
    const s = c * Math.min(1, t * 5) * (1 + Math.sin(t * 5) * 0.05),
      tri = new Path2D();
    if (s <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    tri.moveTo(-0.42 * s, 0.3 * s);
    tri.lineTo(0.42 * s, 0.3 * s);
    tri.lineTo(0.42 * s, -0.3 * s);
    tri.closePath();
    ctx.fillStyle = '#FFD54A';
    ctx.fill(tri);
    ctx.save();
    ctx.clip(tri);
    ctx.fillStyle = '#FFB43F';
    ctx.fillRect(-0.42 * s, 0.19 * s, 0.84 * s, 0.11 * s);
    ctx.fillStyle = 'rgba(201,138,0,.45)';
    for (const [hx, hy, hr] of [
      [0.24, 0.02, 0.08],
      [0.04, 0.14, 0.055],
      [0.32, -0.15, 0.05],
    ]) {
      ctx.beginPath();
      ctx.arc(hx * s, hy * s, hr * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.6, c * 0.07);
    ctx.strokeStyle = INK;
    ctx.stroke(tri);
    ctx.restore();
  };

  const smoke = (x, y) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(107,90,76,.55)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (const q of [-1, 1]) {
      const x0 = x + q * S.c * 0.14;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      for (let j = 1; j <= 5; j++)
        ctx.lineTo(x0 + Math.sin(k.now * 0.006 + j + q) * 2.5, y - j * S.c * 0.09);
      ctx.stroke();
    }
    ctx.restore();
  };

  const star = (x, y, s) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rr = i % 2 ? s * 0.35 : s,
        q = (i * Math.PI) / 4;
      ctx.lineTo(x + Math.cos(q) * rr, y + Math.sin(q) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  const face = ([x, y]) => {
    const c = S.c,
      d = S.dir,
      lw = Math.max(1.4, c * 0.055);
    ctx.save();
    ctx.lineWidth = lw;
    ctx.strokeStyle = INK;
    ctx.lineCap = 'round';
    for (const q of [-1, 1]) {
      const ex = x + q * c * 0.2,
        ey = y - c * 0.07,
        r = c * 0.12;
      if (S.dead) {
        ctx.beginPath();
        ctx.moveTo(ex - r * 0.7, ey - r * 0.7);
        ctx.lineTo(ex + r * 0.7, ey + r * 0.7);
        ctx.moveTo(ex + r * 0.7, ey - r * 0.7);
        ctx.lineTo(ex - r * 0.7, ey + r * 0.7);
        ctx.stroke();
      } else if (S.blink < 0) {
        ctx.beginPath();
        ctx.moveTo(ex - r, ey);
        ctx.lineTo(ex + r, ey);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex, ey, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(ex + d[0] * r * 0.45, ey + d[1] * r * 0.45, r * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.beginPath();
    if (S.dead) ctx.arc(x, y + c * 0.22, c * 0.1, Math.PI * 1.15, Math.PI * 1.85);
    else ctx.arc(x, y + c * 0.08, c * 0.12, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.restore();
  };

  const snake = a => {
    const n = S.body.length,
      pts = S.body.map((p, i) => {
        const q = S.prev[i] || p;
        return at(q.x + (p.x - q.x) * a, q.y + (p.y - q.y) * a);
      });
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = INK;
    ctx.lineWidth = S.c * 0.44;
    ctx.stroke();
    ctx.strokeStyle = '#FFD54A';
    ctx.lineWidth = S.c * 0.3;
    ctx.stroke();
    ctx.restore();
    for (let i = n - 1; i >= 0; i--) {
      const [x, y] = pts[i],
        w = S.c * (i ? 1.08 - (0.3 * i) / n : 1.3);
      k.drawBun(
        {
          s: k.sprites[i % k.sprites.length],
          x,
          y,
          r: i ? Math.sin(S.t * 4 + i) * 0.06 : 0,
          f: i % 2 ? -1 : 1,
          w,
        },
        1,
        1,
      );
    }
    face(pts[0]);
    if (!S.go && !S.dead) {
      const [x, y] = pts[0],
        p = 0.85 + Math.sin(S.t * 6) * 0.12,
        d = S.dir,
        c = S.c;
      const tx = x + d[0] * c * 1.05 * p,
        ty = y + d[1] * c * 1.05 * p;
      ctx.save();
      ctx.fillStyle = '#FF632C';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(tx + d[0] * c * 0.22, ty + d[1] * c * 0.22);
      ctx.lineTo(tx - d[0] * c * 0.12 - d[1] * c * 0.2, ty - d[1] * c * 0.12 + d[0] * c * 0.2);
      ctx.lineTo(tx - d[0] * c * 0.12 + d[1] * c * 0.2, ty - d[1] * c * 0.12 - d[0] * c * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  };

  const draw = () => {
    if (!S) return;
    const a = S.go && !S.dead ? clamp(S.acc * S.speed, 0, 1) : 1;
    ctx.save();
    if (S.shake) ctx.translate(R(-1, 1) * 7 * S.shake, R(-1, 1) * 7 * S.shake);
    board();
    for (const r of S.rocks) {
      const [x, y] = at(r.x, r.y);
      k.drawBun(
        { s: k.burnt[(r.x + r.y) % k.burnt.length], x, y, r: 0, f: 1, w: S.c * 1.05 },
        Math.min(1, r.t * 4),
        1,
      );
      smoke(x, y - S.c * 0.28);
    }
    if (S.food) {
      const [x, y] = at(S.food.x, S.food.y);
      wedge(x, y, S.c, S.food.t);
    }
    if (S.gold) {
      const g = S.gold,
        [x, y] = at(g.x, g.y);
      if (g.life > 2 || Math.sin(g.t * 18) > -0.3)
        k.drawBun(
          { s: k.golden[2], x, y, r: Math.sin(g.t * 3) * 0.15, f: 1, w: S.c * 1.15 },
          Math.min(1, g.t * 4) * (1 + Math.sin(g.t * 6) * 0.05),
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
        S.c * 0.72,
        -Math.PI / 2,
        -Math.PI / 2 + (Math.PI * 2 * Math.max(0, g.life)) / 7,
      );
      ctx.stroke();
      ctx.fillStyle = '#FFE680';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        const q = g.t * 3 + i * 2.1;
        star(x + Math.cos(q) * S.c * 0.7, y + Math.sin(q) * S.c * 0.5, S.c * 0.14);
      }
      ctx.restore();
    }
    snake(a);
    ctx.restore();
  };

  return {
    start,
    update,
    draw,
    stop() {
      S = null;
      swipe = null;
    },
    resize() {
      if (S) layout();
    },
    key(kk) {
      const d = DIRS[kk];
      if (d) turn(d);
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
