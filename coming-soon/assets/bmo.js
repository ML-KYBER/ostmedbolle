(() => {
  const $ = s => document.querySelector(s);
  const cv = $('.rain'), ctx = cv.getContext('2d');
  const hud = $('.hud'), scoreEl = $('.score'), livesEl = $('.lives'), hint = $('.hint');
  const over = $('.over'), resEl = $('.res'), bestEl = $('.best'), playBtn = $('.play');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const AR = 0.71, SW = 280, SH = Math.round(SW * AR), INK = '#2B1D14';
  const BREAD = ['#D9A066', '#C98443', '#F3D9A4', '#FFB43F'], ASH = ['#3B2A20', '#5A4636', '#7A6A5C'];
  const R = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.random() * a.length | 0];
  let W = 0, H = 0, dpr = 1, last = 0, now = 0, mode = 'idle', ambA = 1, G = null, drag = null;
  const sprites = [], burnt = [], amb = [], crumbs = [], pops = [], keys = {};
  const plate = { x: 0, y: 0, w: 140, bump: 0, shake: 0 };

  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

  function bake(img, char) {
    const c = document.createElement('canvas');
    c.width = SW; c.height = SH;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, SW, SH);
    if (char) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(40,20,8,.62)';
      g.fillRect(0, 0, SW, SH);
    }
    return c;
  }

  function ambSpawn(b, top) {
    const sm = W < 600;
    b.w = R(sm ? 54 : 64, sm ? 92 : 116);
    b.s = pick(sprites); b.own = false; b.bites = 0; b.die = 0; b.pop = 0;
    b.x = R(-0.05, 1.05) * W;
    b.y = top && !still ? -b.w : R(0, H);
    b.vy = still ? 0 : 14 + b.w * 0.3;
    b.r = R(-0.5, 0.5); b.vr = still ? 0 : R(-0.25, 0.25);
    b.ph = R(0, 6.3); b.f = Math.random() < 0.5 ? -1 : 1;
    return b;
  }

  function ambFill() {
    const n = Math.round(Math.min(14, Math.max(6, W * H / 70000)));
    while (amb.length < n) amb.push(ambSpawn({}, false));
    amb.length = n;
    amb.sort((a, b) => a.w - b.w);
  }

  function local(b, px, py) {
    const dx = px - b.x, dy = py - b.y, c = Math.cos(b.r), s = Math.sin(b.r);
    return [(dx * c + dy * s) * b.f, -dx * s + dy * c];
  }

  function hit(b, px, py, k) {
    const [lx, ly] = local(b, px, py);
    return (lx / (b.w * 0.45 * k)) ** 2 + (ly / (b.w * AR * 0.46 * k)) ** 2 <= 1;
  }

  function burst(x, y, n, cols, sp = 1) {
    for (let i = 0; i < n; i++) {
      const a = R(-Math.PI * 0.95, -Math.PI * 0.05), v = R(80, 260) * sp;
      crumbs.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: R(0, 6.3), vr: R(-8, 8), s: R(2, 5), c: pick(cols), l: R(0.6, 1.1), t: 0 });
    }
  }

  function pop(x, y, txt) { pops.push({ x, y, txt, t: 0 }); }

  function bite(b, px, py) {
    if (!b.own) {
      const c = document.createElement('canvas');
      c.width = SW; c.height = SH;
      c.getContext('2d').drawImage(b.s, 0, 0);
      b.s = c; b.own = true;
    }
    const [lx, ly] = local(b, px, py);
    const ex = lx / (b.w * 0.45), ey = ly / (b.w * AR * 0.46);
    const a = Math.hypot(ex, ey) < 0.2 ? R(0, 6.3) : Math.atan2(ey, ex);
    const r = SW * 0.17, g = b.s.getContext('2d');
    const cx = SW / 2 + Math.cos(a) * (SW * 0.44 + r * 0.25), cy = SH / 2 + Math.sin(a) * (SH * 0.44 + r * 0.25);
    const circ = [[cx, cy, r * 0.8]];
    for (const k of [-0.95, -0.32, 0.32, 0.95]) circ.push([cx + Math.cos(a + Math.PI + k) * r * 0.62, cy + Math.sin(a + Math.PI + k) * r * 0.62, r * 0.42]);
    const path = () => { g.beginPath(); for (const [x, y, rr] of circ) { g.moveTo(x + rr, y); g.arc(x, y, rr, 0, Math.PI * 2); } };
    g.globalCompositeOperation = 'destination-out';
    path(); g.fill();
    g.globalCompositeOperation = 'source-atop';
    for (const [col, lw] of [['#F6E2B8', SW * 0.05], [INK, SW * 0.022]]) {
      g.strokeStyle = col; g.lineWidth = lw;
      for (const [x, y, rr] of circ) { g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.stroke(); }
    }
    g.globalCompositeOperation = 'source-over';
    b.bites++; b.pop = 1;
    burst(px, py, 9, BREAD);
    if (b.bites >= 3) { b.die = 0.001; burst(b.x, b.y, 22, BREAD, 1.2); }
  }

  function resize() {
    W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    plate.w = Math.min(170, Math.max(118, W * 0.3));
    plate.y = H - Math.max(70, H * 0.11);
    plate.x = Math.min(Math.max(plate.x || W / 2, plate.w / 2), W - plate.w / 2);
    if (sprites.length) ambFill();
  }

  function setLives() {
    [...livesEl.children].forEach((el, i) => el.classList.toggle('lost', i >= G.lives));
    livesEl.setAttribute('aria-label', `${G.lives} liv tilbage`);
  }

  function start() {
    mode = 'play';
    G = { t: 0, next: 0.7, score: 0, lives: 3, buns: [] };
    plate.x = W / 2; plate.bump = 0; plate.shake = 0;
    document.documentElement.classList.add('playing');
    over.hidden = true; hud.hidden = false;
    scoreEl.textContent = '0'; setLives();
    hint.hidden = true; void hint.offsetWidth; hint.hidden = false;
  }

  function back() {
    mode = 'idle'; G = null; drag = null;
    document.documentElement.classList.remove('playing');
    hud.hidden = true; over.hidden = true; hint.hidden = true;
    amb.forEach(b => ambSpawn(b, false));
    playBtn.focus({ preventScroll: true });
  }

  function lose() {
    G.lives--; setLives();
    livesEl.classList.remove('hit'); void livesEl.offsetWidth; livesEl.classList.add('hit');
    if (G.lives > 0) return;
    mode = 'over';
    let best = 0;
    try { best = +localStorage.getItem('bmo-fang-rekord') || 0; } catch (e) {}
    const rec = G.score > best;
    if (rec) try { localStorage.setItem('bmo-fang-rekord', G.score); } catch (e) {}
    resEl.textContent = `${G.score} ${G.score === 1 ? 'bolle' : 'boller'}`;
    bestEl.textContent = rec && G.score > 0 ? 'Ny rekord!' : `Rekord: ${Math.max(best, G.score)}`;
    setTimeout(() => { if (mode !== 'over') return; over.hidden = false; $('.again').focus({ preventScroll: true }); }, 650);
  }

  function spawn() {
    const t = G.t, w = W < 600 ? 66 : 84;
    const isB = Math.random() < (t < 5 ? 0 : Math.min(0.3, 0.1 + t * 0.004));
    const i = Math.random() * sprites.length | 0;
    G.buns.push({
      s: isB ? burnt[i] : sprites[i], burnt: isB, w, st: 0, t: 0,
      x: R(w * 0.6, W - w * 0.6), y: -w,
      vy: (200 + Math.min(t * 8, 340)) * (H / 800) * R(0.9, 1.15), vx: R(-30, 30),
      r: R(-0.4, 0.4), vr: R(-1.2, 1.2), f: Math.random() < 0.5 ? -1 : 1
    });
    G.next = Math.max(0.36, 1.05 - t * 0.011) * R(0.8, 1.2);
  }

  function swat(b, px) {
    b.st = 2; b.vx = (b.x < px ? -1 : 1) * R(500, 700); b.vy = -R(350, 500); b.vr = R(-14, 14);
    burst(b.x, b.y, 12, ASH, 1.2);
  }

  function updateGame(dt) {
    if (mode === 'play') {
      G.t += dt;
      G.next -= dt;
      if (G.next <= 0) spawn();
      const dir = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0);
      plate.x += dir * Math.min(760, W * 1.1) * dt;
    }
    plate.x = Math.min(Math.max(plate.x, plate.w / 2), W - plate.w / 2);
    plate.bump = Math.max(0, plate.bump - dt * 5);
    plate.shake = Math.max(0, plate.shake - dt * 2.5);
    const top = plate.y - plate.w * 0.1;
    for (const b of G.buns) {
      b.t += dt;
      if (b.st === 0) {
        const prev = b.y + b.w * AR * 0.44;
        b.y += b.vy * dt; b.x += b.vx * dt; b.r += b.vr * dt;
        if (b.x < b.w / 2 || b.x > W - b.w / 2) b.vx *= -1;
        const bottom = b.y + b.w * AR * 0.44;
        if (mode === 'play' && prev < top && bottom >= top && Math.abs(b.x - plate.x) < plate.w * 0.5 + b.w * 0.15) {
          b.st = 1; b.t = 0; b.dx = b.x - plate.x;
          if (b.burnt) {
            plate.shake = 1; burst(plate.x, top, 16, ASH, 1.1); pop(plate.x, top - 40, 'Av!'); lose();
          } else {
            G.score++; scoreEl.textContent = G.score; plate.bump = 1; pop(b.x, top - 30, '+1');
          }
        } else if (b.y - b.w > H) {
          b.st = 9;
          if (mode === 'play' && !b.burnt) { pop(Math.min(Math.max(b.x, 40), W - 40), H - 40, 'Øv!'); lose(); }
        }
      } else if (b.st === 1) {
        b.x = plate.x + b.dx; b.y = top - b.w * AR * 0.3;
        if (b.t > 0.3) b.st = 9;
      } else if (b.st === 2) {
        b.vy += 1400 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
        if (b.y - b.w > H || b.x < -b.w || b.x > W + b.w) b.st = 9;
      }
    }
    G.buns = G.buns.filter(b => b.st !== 9);
  }

  function drawBun(b, s, a) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.scale(b.f * s, s);
    ctx.drawImage(b.s, -b.w / 2, -b.w * AR / 2, b.w, b.w * AR);
    ctx.restore();
  }

  function smoke(b) {
    ctx.save();
    ctx.strokeStyle = 'rgba(107,90,76,.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (const k of [-1, 1]) {
      const x0 = b.x + k * b.w * 0.14, y0 = b.y - b.w * AR * 0.42;
      ctx.beginPath(); ctx.moveTo(x0, y0);
      for (let j = 1; j <= 6; j++) ctx.lineTo(x0 + Math.sin(now * 0.006 + j + k) * 3, y0 - j * 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlate() {
    const w = plate.w, h = w * 0.2, s = 1 + plate.bump * 0.06;
    ctx.save();
    ctx.translate(plate.x + Math.sin(now * 0.06) * 6 * plate.shake, plate.y);
    ctx.scale(s, 1 / s);
    ctx.lineWidth = 2.4; ctx.strokeStyle = INK;
    const el = (y, rx, ry, fill, stroke) => { ctx.beginPath(); ctx.ellipse(0, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); if (stroke) ctx.stroke(); };
    el(h * 0.2, w / 2, h / 2, '#E3D6BD', true);
    el(0, w / 2, h / 2, '#FFF9EE', true);
    el(0, w * 0.32, h * 0.28, '#EFE5D2', false);
    ctx.restore();
  }

  function frame(t) {
    now = t;
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    ambA += ((mode === 'idle' ? 1 : 0) - ambA) * Math.min(1, dt * 6);
    for (const b of amb) {
      b.pop = Math.max(0, b.pop - dt * 5);
      if (b.die) { b.die += dt; if (b.die > 0.25) ambSpawn(b, true); continue; }
      b.y += b.vy * dt; b.r += b.vr * dt;
      if (!still) b.x += Math.sin(t / 1000 * 0.6 + b.ph) * 8 * dt;
      if (b.y - b.w > H) ambSpawn(b, true);
    }
    if (G) updateGame(dt);
    for (const c of crumbs) { c.t += dt; c.vy += 900 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.r += c.vr * dt; }
    for (let i = crumbs.length - 1; i >= 0; i--) if (crumbs[i].t > crumbs[i].l) crumbs.splice(i, 1);
    for (const p of pops) p.t += dt;
    for (let i = pops.length - 1; i >= 0; i--) if (pops[i].t > 0.8) pops.splice(i, 1);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (ambA > 0.01) for (const b of amb) {
      const k = b.die ? 1 - b.die / 0.25 : 1;
      drawBun(b, (1 - 0.1 * b.pop) * (0.6 + 0.4 * k), ambA * k);
    }
    if (G) {
      drawPlate();
      for (const b of G.buns) {
        const k = b.st === 1 ? 1 - b.t / 0.3 : 1;
        drawBun(b, k, b.burnt && b.st === 1 ? k : 1);
        if (b.burnt && b.st !== 1) smoke(b);
      }
    }
    for (const c of crumbs) {
      ctx.save();
      ctx.globalAlpha = 1 - c.t / c.l;
      ctx.translate(c.x, c.y); ctx.rotate(c.r);
      ctx.fillStyle = c.c; ctx.fillRect(-c.s / 2, -c.s / 2, c.s, c.s * 0.8);
      ctx.restore();
    }
    ctx.font = `400 ${W < 600 ? 30 : 36}px "Caveat Brush", cursive`;
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (const p of pops) {
      const y = p.y - p.t * 50;
      ctx.globalAlpha = 1 - p.t / 0.8;
      ctx.lineWidth = 5; ctx.strokeStyle = '#F9F3E8'; ctx.strokeText(p.txt, p.x, y);
      ctx.fillStyle = '#E0501D'; ctx.fillText(p.txt, p.x, y);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  addEventListener('pointerdown', e => {
    if (e.target.closest('a, button, .over, .logo')) return;
    const x = e.clientX, y = e.clientY;
    if (mode === 'idle') {
      for (let i = amb.length - 1; i >= 0; i--) if (!amb[i].die && hit(amb[i], x, y, 1.1)) return bite(amb[i], x, y);
      return;
    }
    if (mode !== 'play') return;
    const k = e.pointerType === 'mouse' ? 1.15 : 1.5;
    for (let i = G.buns.length - 1; i >= 0; i--) {
      const b = G.buns[i];
      if (b.burnt && b.st === 0 && hit(b, x, y, k)) return swat(b, x);
    }
    if (e.pointerType !== 'mouse') drag = { id: e.pointerId, x };
  });

  addEventListener('pointermove', e => {
    const x = e.clientX, y = e.clientY;
    if (mode === 'play') {
      if (e.pointerType === 'mouse') plate.x = x;
      else if (drag && drag.id === e.pointerId) { plate.x += (x - drag.x) * 1.3; drag.x = x; }
    }
    if (e.pointerType !== 'mouse') return;
    const hot = mode === 'idle' ? amb.some(b => !b.die && hit(b, x, y, 1.1)) : mode === 'play' && G.buns.some(b => b.burnt && b.st === 0 && hit(b, x, y, 1.15));
    document.documentElement.style.cursor = hot ? 'pointer' : '';
  });

  const endDrag = e => { if (drag && drag.id === e.pointerId) drag = null; };
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);

  addEventListener('keydown', e => {
    if (mode === 'idle') return;
    if (e.key === 'Escape') return back();
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(k)) { keys[k] = true; e.preventDefault(); }
  });
  addEventListener('keyup', e => { delete keys[e.key.length === 1 ? e.key.toLowerCase() : e.key]; });
  addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
  addEventListener('resize', resize);

  const logo = $('.logo');
  logo.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || still) return;
    const r = logo.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    logo.style.setProperty('--ry', `${x * 22}deg`);
    logo.style.setProperty('--rx', `${-y * 22}deg`);
  });
  logo.addEventListener('pointerleave', () => { logo.style.removeProperty('--rx'); logo.style.removeProperty('--ry'); });
  logo.addEventListener('click', e => {
    if (still) return;
    logo.classList.remove('squish'); void logo.offsetWidth; logo.classList.add('squish');
    const r = logo.getBoundingClientRect(), x0 = e.clientX - r.left, y0 = e.clientY - r.top;
    for (let i = 0; i < 14; i++) {
      const c = document.createElement('i');
      c.className = 'crumb'; c.style.background = pick(BREAD); c.style.left = `${x0}px`; c.style.top = `${y0}px`;
      logo.append(c);
      const a = R(-Math.PI * 0.95, -Math.PI * 0.05), v = R(50, 120), dx = Math.cos(a) * v, dy = Math.sin(a) * v;
      c.animate([
        { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
        { transform: `translate(${dx}px,${dy}px) rotate(${R(-360, 360)}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${dx * 1.4}px,${dy + 140}px) rotate(${R(-720, 720)}deg)`, opacity: 0 }
      ], { duration: R(700, 1000), easing: 'cubic-bezier(.2,.6,.4,1)' }).onfinish = () => c.remove();
    }
  });

  playBtn.addEventListener('click', start);
  $('.again').addEventListener('click', start);
  $('.back').addEventListener('click', back);
  $('.x').addEventListener('click', back);

  Promise.all([1, 2, 3, 4, 5, 6].map(i => load(`assets/bun-${i}.svg`))).then(imgs => {
    for (const img of imgs) { sprites.push(bake(img, false)); burnt.push(bake(img, true)); }
    resize();
    document.fonts && document.fonts.load('36px "Caveat Brush"');
    requestAnimationFrame(t => { last = t; frame(t); });
  }).catch(() => { playBtn.hidden = true; });
  resize();
})();
