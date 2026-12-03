window.bmoSpil.brud = k => {
  const { ctx, snd, R, clamp, INK } = k;
  const BR = 9;
  const LEVELS = [
    ['11111111', '11111111', '22222222', '11111111', '11111111'],
    ['...22...', '..2112..', '.211112.', '21111112', '22222222'],
    ['111..2...2..11.', '1..1.22.22.1..1', '111..2.2.2.1..1', '1..1.2...2.1..1', '111..2...2..11.'],
    ['2.2.2.2.', '.1.1.1.1', '1.1.1.1.', '.2.2.2.2', '1.1.1.1.', '33....33'],
    ['.22...22.', '2112.2112', '211111112', '.2111112.', '..21112..', '...212...', '....2....'],
  ];
  const KIND = {
    1: { hp: 1, col: '#FFD54A', pts: 10 },
    2: { hp: 2, col: '#FFB43F', pts: 15 },
    3: { hp: Infinity, col: '#5A4636', pts: 0 },
  };
  const POW = ['bred', 'bred', 'tre', 'tre', 'ro', 'ro', 'liv'];
  const POW_COL = { bred: '#FFD54A', tre: '#FF632C', ro: '#FFF9EE', liv: '#FFB43F' };
  let S = null,
    drag = null;

  const view = () => {
    const top = k.top + 8,
      ah = k.H - top - 14,
      aw = k.W - 16;
    S.sc = Math.min(aw / S.fw, ah / S.fh);
    S.fx = (k.W - S.fw * S.sc) / 2;
    S.fy = top + (ah - S.fh * S.sc) / 2;
  };
  const shape = () => ((k.W - 16) / (k.H - k.top - 22) > 1.15 ? [600, 420] : [400, 600]);
  const X = x => S.fx + x * S.sc,
    Y = y => S.fy + y * S.sc;
  const speed = () => S.base * (S.slow > 0 ? 0.7 : 1) * (1 + Math.min(0.35, S.hits * 0.012));

  const reset = () => {
    S.balls = [
      { x: S.pad.x, y: S.py - 6 - BR, vx: 0, vy: 0, stuck: true, spin: 0, s: R(0, 6) | 0 },
    ];
    S.wide = 0;
    S.slow = 0;
    S.pows = [];
    S.chain = 0;
  };

  const level = () => {
    const rows = LEVELS[S.lv % LEVELS.length],
      cols = rows[0].length,
      gap = 4,
      bw = (S.fw - 28 - gap * (cols - 1)) / cols,
      bh = cols > 10 ? 14 : 17;
    S.bricks = [];
    rows.forEach((row, j) =>
      [...row].forEach((ch, i) => {
        if (ch === '.') return;
        const t = +ch;
        S.bricks.push({
          x: 14 + i * (bw + gap),
          y: 64 + j * (bh + gap),
          w: bw,
          h: bh,
          t,
          hp: KIND[t].hp,
          hit: 0,
          dead: false,
        });
      }),
    );
    S.left = S.bricks.filter(b => b.t !== 3).length;
    S.base = (Math.min(520, 300 + S.lv * 28) * S.fh) / 600;
    S.hits = 0;
    reset();
    if (S.lv) k.pop(k.W / 2, Y(S.fh * 0.5), `Bane ${S.lv + 1}`);
  };

  const launch = () => {
    if (!S || S.dead || S.wait > 0) return;
    for (const b of S.balls) {
      if (!b.stuck) continue;
      const a = R(-0.35, 0.35),
        sp = speed();
      b.vx = Math.sin(a) * sp;
      b.vy = -Math.cos(a) * sp;
      b.stuck = false;
      snd.plop(0.3);
    }
  };

  const grant = (t, x) => {
    const px = X(x),
      py = Y(S.py) - 34;
    if (t === 'bred') {
      S.wide = 12;
      k.pop(px, py, 'Bred tallerken!', '#C98A00');
    } else if (t === 'ro') {
      S.slow = 10;
      k.pop(px, py, 'Ro på!', '#C98A00');
    } else if (t === 'liv') {
      S.lives = Math.min(5, S.lives + 1);
      k.lives(S.lives);
      k.pop(px, py, '+1 liv', '#C98A00');
    } else {
      const src = S.balls.find(b => !b.stuck) || S.balls[0];
      for (const da of [-0.45, 0.45]) {
        if (S.balls.length >= 6) break;
        const sp = Math.hypot(src.vx, src.vy) || speed(),
          a = Math.atan2(src.vx, -src.vy) + da;
        S.balls.push({
          x: src.x,
          y: src.y,
          vx: Math.sin(a) * sp,
          vy: -Math.cos(a) * sp,
          stuck: src.stuck,
          spin: 0,
          s: R(0, 6) | 0,
        });
      }
      k.pop(px, py, 'Tre boller!', '#C98A00');
    }
    snd.gold();
  };

  const cleared = () => {
    const bonus = 100 * (S.lv + 1);
    S.score += bonus;
    k.score(S.score);
    k.pop(k.W / 2, Y(S.fh * 0.45), `Bane klaret! +${bonus}`);
    k.burst(k.W / 2, Y(S.fh * 0.45), 30, ['#FFD54A', '#FFB43F', '#FF632C', '#FFF1B8'], 1.4);
    snd.combo();
    S.wait = 1.5;
  };

  const hitBrick = br => {
    br.hit = 1;
    if (br.t === 3) {
      snd.tone('square', 300, 280, 0.05, 0.05);
      return;
    }
    br.hp--;
    S.chain++;
    const pts = KIND[br.t].pts + Math.min(20, (S.chain - 1) * 2),
      cx = X(br.x + br.w / 2),
      cy = Y(br.y + br.h / 2);
    S.score += pts;
    k.score(S.score);
    if (br.hp > 0) {
      snd.tone('triangle', 500, 420, 0.07, 0.12);
      k.burst(cx, cy, 4, ['#FFB43F', '#E8A21A'], 0.4);
      return;
    }
    br.dead = true;
    S.left--;
    k.burst(
      cx,
      cy,
      12,
      br.t === 2 ? ['#FFB43F', '#E8A21A', '#FFD54A'] : ['#FFD54A', '#FFF1B8', '#FFB43F'],
      0.7,
    );
    snd.crunch();
    if (S.chain >= 4 && S.chain % 2 === 0) k.pop(cx, cy - 10, `Kæde ×${S.chain}`);
    if (Math.random() < 0.13 && S.pows.length < 3)
      S.pows.push({ x: br.x + br.w / 2, y: br.y + br.h / 2, t: k.pick(POW), r: 0 });
    if (S.left === 0) cleared();
  };

  const collide = b => {
    if (b.x < BR) {
      b.x = BR;
      b.vx = Math.abs(b.vx);
    } else if (b.x > S.fw - BR) {
      b.x = S.fw - BR;
      b.vx = -Math.abs(b.vx);
    }
    if (b.y < BR) {
      b.y = BR;
      b.vy = Math.abs(b.vy);
    }
    const p = S.pad;
    if (
      b.vy > 0 &&
      b.y + BR >= S.py - 6 &&
      b.y + BR <= S.py + 10 &&
      Math.abs(b.x - p.x) <= p.w / 2 + BR * 0.7
    ) {
      const a = clamp((b.x - p.x) / (p.w / 2), -1, 1) * 1.05,
        sp = speed();
      b.vx = Math.sin(a) * sp;
      b.vy = -Math.cos(a) * sp;
      b.y = S.py - 6 - BR;
      S.hits++;
      S.chain = 0;
      p.bump = 1;
      snd.plop(0.35);
      return;
    }
    for (const br of S.bricks) {
      if (br.dead) continue;
      const nx = clamp(b.x, br.x, br.x + br.w),
        ny = clamp(b.y, br.y, br.y + br.h),
        dx = b.x - nx,
        dy = b.y - ny;
      if (dx * dx + dy * dy > BR * BR) continue;
      if (!dx && !dy) b.vy = -b.vy;
      else if (Math.abs(dx) > Math.abs(dy)) {
        b.vx = dx > 0 ? Math.abs(b.vx) : -Math.abs(b.vx);
        b.x = nx + Math.sign(dx) * BR;
      } else {
        b.vy = dy > 0 ? Math.abs(b.vy) : -Math.abs(b.vy);
        b.y = ny + Math.sign(dy) * BR;
      }
      hitBrick(br);
      return;
    }
  };

  const lose = () => {
    S.lives--;
    k.lives(S.lives);
    k.hit();
    snd.av();
    k.pop(X(S.pad.x), Y(S.py) - 40, 'Øv!');
    if (S.lives <= 0) {
      S.dead = 0.001;
      S.pows = [];
      return;
    }
    reset();
  };

  const update = dt => {
    if (!S) return;
    const p = S.pad;
    p.bump = Math.max(0, p.bump - dt * 5);
    S.wide = Math.max(0, S.wide - dt);
    S.slow = Math.max(0, S.slow - dt);
    p.w += ((S.wide > 0 ? 1.5 : 1) * S.pw - p.w) * Math.min(1, dt * 8);
    S.t += dt;
    for (const br of S.bricks) br.hit = Math.max(0, br.hit - dt * 4);
    if (S.dead) {
      S.dead += dt;
      if (S.dead > 0.9 && !S.done) {
        S.done = true;
        k.end();
      }
      return;
    }
    if (S.wait > 0) {
      S.wait -= dt;
      if (S.wait <= 0) {
        S.lv++;
        level();
      }
      return;
    }
    const dir = (k.keys.ArrowRight || k.keys.d ? 1 : 0) - (k.keys.ArrowLeft || k.keys.a ? 1 : 0);
    p.x = clamp(p.x + dir * 1.3 * S.fw * dt, p.w / 2 + 4, S.fw - p.w / 2 - 4);
    const sp = speed();
    for (const b of S.balls) {
      if (b.stuck) {
        b.x = p.x;
        b.y = S.py - 6 - BR;
        continue;
      }
      const m = Math.hypot(b.vx, b.vy) || 1;
      b.vx *= sp / m;
      b.vy *= sp / m;
      if (Math.abs(b.vy) < sp * 0.28) {
        b.vy = (b.vy < 0 ? -1 : 1) * sp * 0.28;
        b.vx = (b.vx < 0 ? -1 : 1) * Math.sqrt(sp * sp - b.vy * b.vy);
      }
      const n = Math.ceil((sp * dt) / 4);
      for (let i = 0; i < n && !b.out && !(S.wait > 0); i++) {
        b.x += (b.vx * dt) / n;
        b.y += (b.vy * dt) / n;
        collide(b);
        if (b.y - BR > S.fh) b.out = true;
      }
      b.spin += b.vx * dt * 0.02;
    }
    S.balls = S.balls.filter(b => !b.out);
    for (const pw of S.pows) {
      pw.y += 120 * dt;
      pw.r += dt * 3;
      if (pw.y + 14 >= S.py - 8 && pw.y - 14 <= S.py + 8 && Math.abs(pw.x - p.x) <= p.w / 2 + 12) {
        pw.got = true;
        grant(pw.t, pw.x);
      } else if (pw.y > S.fh + 20) pw.got = true;
    }
    S.pows = S.pows.filter(q => !q.got);
    if (!S.balls.length && !(S.wait > 0)) lose();
  };

  const field = () => {
    const x = X(0),
      y = Y(0),
      w = S.fw * S.sc,
      h = S.fh * S.sc,
      rr = 16;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(x + 5, y + 5, w, h, rr);
    ctx.fill();
    ctx.fillStyle = '#FFF9EE';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, rr);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(43,29,20,.07)';
    const g = 20 * S.sc;
    for (let yy = y + g / 2; yy < y + h; yy += g)
      for (let xx = x + g / 2; xx < x + w; xx += g) ctx.fillRect(xx, yy, 2, 2);
    ctx.restore();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, rr);
    ctx.stroke();
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(224,80,29,.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 12, Y(S.fh - 10));
    ctx.lineTo(x + w - 12, Y(S.fh - 10));
    ctx.stroke();
    ctx.restore();
  };

  const brick = br => {
    const j = br.hit ? R(-1, 1) * 2 * br.hit : 0,
      x = X(br.x) + j,
      y = Y(br.y),
      w = br.w * S.sc,
      h = br.h * S.sc,
      p = new Path2D();
    p.roundRect(x, y, w, h, Math.min(5 * S.sc, h * 0.35));
    ctx.fillStyle = KIND[br.t].col;
    ctx.fill(p);
    ctx.save();
    ctx.clip(p);
    if (br.t === 3) {
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      for (const [fx, fy] of [
        [0.2, 0.3],
        [0.55, 0.65],
        [0.8, 0.35],
      ]) {
        ctx.beginPath();
        ctx.arc(x + w * fx, y + h * fy, h * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillRect(x, y, w, h * 0.25);
      ctx.fillStyle = 'rgba(201,138,0,.38)';
      for (const [fx, fy, fr] of [
        [0.28, 0.6, 0.16],
        [0.7, 0.42, 0.12],
      ]) {
        ctx.beginPath();
        ctx.ellipse(x + w * fx, y + h * fy, h * fr * 1.3, h * fr, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (br.t === 2 && br.hp === 1) {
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
    ctx.stroke(p);
  };

  const plate = () => {
    const p = S.pad,
      w = p.w * S.sc,
      h = w * 0.2,
      s = 1 + p.bump * 0.06;
    ctx.save();
    ctx.translate(X(p.x), Y(S.py));
    ctx.scale(s, 1 / s);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = INK;
    for (const [dy, rx, ry, col, line] of [
      [h * 0.2, w / 2, h / 2, '#E3D6BD', true],
      [0, w / 2, h / 2, '#FFF9EE', true],
      [0, w * 0.32, h * 0.28, '#EFE5D2', false],
    ]) {
      ctx.beginPath();
      ctx.ellipse(0, dy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      if (line) ctx.stroke();
    }
    ctx.restore();
  };

  const badge = pw => {
    const r = 14 * S.sc;
    ctx.save();
    ctx.translate(X(pw.x), Y(pw.y));
    ctx.rotate(Math.sin(pw.r) * 0.2);
    ctx.fillStyle = POW_COL[pw.t];
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.lineWidth = Math.max(1.5, r * 0.16);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (pw.t === 'bred') {
      ctx.moveTo(-r * 0.55, 0);
      ctx.lineTo(r * 0.55, 0);
      ctx.moveTo(-r * 0.3, -r * 0.25);
      ctx.lineTo(-r * 0.55, 0);
      ctx.lineTo(-r * 0.3, r * 0.25);
      ctx.moveTo(r * 0.3, -r * 0.25);
      ctx.lineTo(r * 0.55, 0);
      ctx.lineTo(r * 0.3, r * 0.25);
      ctx.stroke();
    } else if (pw.t === 'tre') {
      for (const q of [-0.45, 0, 0.45]) {
        ctx.moveTo(q * r + r * 0.17, 0);
        ctx.arc(q * r, 0, r * 0.17, 0, Math.PI * 2);
      }
      ctx.fill();
    } else if (pw.t === 'ro') {
      ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r * 0.35);
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.25, r * 0.12);
      ctx.stroke();
    } else {
      ctx.moveTo(0, r * 0.5);
      ctx.bezierCurveTo(-r * 0.9, -r * 0.05, -r * 0.45, -r * 0.75, 0, -r * 0.3);
      ctx.bezierCurveTo(r * 0.45, -r * 0.75, r * 0.9, -r * 0.05, 0, r * 0.5);
      ctx.fill();
    }
    ctx.restore();
  };

  const draw = () => {
    if (!S) return;
    field();
    for (const br of S.bricks) if (!br.dead) brick(br);
    for (const pw of S.pows) badge(pw);
    plate();
    for (const b of S.balls)
      k.drawBun(
        {
          s: k.sprites[b.s % k.sprites.length],
          x: X(b.x),
          y: Y(b.y),
          r: b.spin,
          f: 1,
          w: BR * 2.5 * S.sc,
        },
        1,
        1,
      );
    if (S.balls.some(b => b.stuck) && !S.dead && !(S.wait > 0)) {
      ctx.save();
      ctx.font = `400 ${Math.round(24 * Math.max(0.8, S.sc))}px "Caveat Brush", cursive`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = 0.65 + Math.sin(S.t * 5) * 0.35;
      const tx = X(S.pad.x),
        ty = Y(S.py - 52);
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#F9F3E8';
      ctx.strokeText(k.fine ? 'Klik!' : 'Tryk!', tx, ty);
      ctx.fillStyle = '#E0501D';
      ctx.fillText(k.fine ? 'Klik!' : 'Tryk!', tx, ty);
      ctx.restore();
    }
  };

  return {
    start() {
      const [fw, fh] = shape();
      S = {
        fw,
        fh,
        py: fh - 40,
        pw: (76 * fw) / 400,
        lv: 0,
        lives: 3,
        score: 0,
        pad: { x: fw / 2, w: (76 * fw) / 400, bump: 0 },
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
      view();
      level();
      k.lives(3);
    },
    stop() {
      S = null;
      drag = null;
    },
    update,
    draw,
    resize() {
      if (S) view();
    },
    down(e) {
      if (!S) return;
      if (e.pointerType === 'mouse') {
        launch();
        return;
      }
      drag = { id: e.pointerId, x: e.clientX, x0: e.clientX };
    },
    move(e) {
      if (!S) return;
      const p = S.pad;
      if (e.pointerType === 'mouse') {
        p.x = clamp((e.clientX - S.fx) / S.sc, p.w / 2 + 4, S.fw - p.w / 2 - 4);
        return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      p.x = clamp(p.x + ((e.clientX - drag.x) / S.sc) * 1.3, p.w / 2 + 4, S.fw - p.w / 2 - 4);
      drag.x = e.clientX;
    },
    up(e) {
      if (!drag || drag.id !== e.pointerId) return;
      if (Math.abs(e.clientX - drag.x0) < 12) launch();
      drag = null;
    },
    key(kk) {
      if (kk === ' ' || kk === 'ArrowUp' || kk === 'w' || kk === 'Enter') launch();
    },
  };
};
