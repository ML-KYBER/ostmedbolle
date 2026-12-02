(() => {
  const $ = s => document.querySelector(s);
  const root = document.documentElement;
  const cv = $('.rain'), ctx = cv.getContext('2d');
  const hud = $('.hud'), scoreEl = $('.score'), comboEl = $('.combo'), livesEl = $('.lives'), hint = $('.hint'), statEl = $('.stat'), stage = $('.stage'), pauseEl = $('.pause');
  const over = $('.over'), leadEl = $('.over .lead'), resEl = $('.res'), bestEl = $('.best'), playBtn = $('.play'), logo = $('.logo');
  const form = $('.save'), nameIn = $('.nm'), saveBtn = $('.save button'), saved = $('.saved'), list = $('.board ol');
  const tabs = [...document.querySelectorAll('.tab')], sndBtn = $('.snd');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const AR = 0.71, SW = 280, SH = Math.round(SW * AR), INK = '#2B1D14', API = 'api/score.php';
  const BREAD = ['#D9A066', '#C98443', '#F3D9A4', '#FFB43F'], ASH = ['#3B2A20', '#5A4636', '#7A6A5C'], GOLD = ['#FFD54A', '#FFB43F', '#FFF1B8', '#E8A21A'];
  const R = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.random() * a.length | 0];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  let W = 0, H = 0, dpr = 1, last = 0, now = 0, mode = 'idle', ambA = 1, G = null, drag = null, typed = '', taps = 0, tapT = 0, plopT = 0;
  const sprites = [], burnt = [], golden = [], amb = [], crumbs = [], pops = [], keys = {};
  const plate = { x: 0, y: 0, w: 140, bump: 0, shake: 0 };
  const storm = { on: false, drain: false, t: 0, acc: 0, rate: 0, left: 0, col: 8, buns: [], heap: null };
  const lb = { tab: 'day', data: null, err: false, mine: null };
  const V = (document.currentScript && new URL(document.currentScript.src).searchParams.get('v')) || '1';
  const GAMES = {
    fang: { lead: 'Du fangede', one: 'bolle', many: 'boller', hint: 'Fang bollerne på tallerkenen.<br>Tryk de brændte væk.<br>Guld giver +5.' },
    slange: { lead: 'Slangen spiste', one: 'ost', many: 'oste', hint: (fine ? 'Styr med piletasterne.' : 'Swipe for at styre.') + '<br>Spis osten, guld giver +5.<br>Undgå kanten og de brændte.' },
    ost: { lead: 'Du stablede', one: 'skive', many: 'skiver', hint: 'Tryk for at lægge skiven.<br>Det, der stikker ud, falder af.<br>Ramt plet giver +2.' },
    vende: { lead: 'Du fik', one: 'point', many: 'point', hint: '' },
    brud: { lead: 'Du fik', one: 'point', many: 'point', hint: (fine ? 'Styr tallerkenen med musen.<br>Klik for at sende bollen.' : 'Træk for at styre tallerkenen.<br>Tryk for at sende bollen.') + '<br>Knus alle osteklodser.' }
  };
  const mods = {};
  let cur = 'fang', mod = null, paused = false;

  const intro = $('.intro');
  if (intro && (still || document.documentElement.classList.contains('from-deck'))) intro.remove();
  else if (intro) {
    const word = $('.intro-word'), hole = $('.intro-hole');
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      intro.remove();
      logo.classList.remove('squish'); void logo.offsetWidth; logo.classList.add('squish');
    };
    const move = () => {
      const l = logo.getBoundingClientRect(), w = word.getBoundingClientRect();
      const cx = l.left + l.width / 2, cy = l.top + l.height / 2;
      intro.style.setProperty('--ix', `${cx}px`);
      intro.style.setProperty('--iy', `${cy}px`);
      word.style.transform = `translate(${cx - (w.left + w.width / 2)}px, ${cy - (w.top + w.height / 2)}px) scale(${(l.width * 0.6) / w.width})`;
    };
    const open = fast => {
      if (intro.classList.contains('out')) return;
      if (fast) { move(); hole.style.transitionDuration = '.35s'; }
      intro.classList.add('out');
      setTimeout(finish, fast ? 380 : 750);
    };
    const fonts = document.fonts ? Promise.race([document.fonts.load('400 100px "Caveat Brush"'), new Promise(r => setTimeout(r, 700))]) : Promise.resolve();
    fonts.then(() => {
      if (done) return;
      intro.classList.add('go');
      setTimeout(() => { if (!intro.classList.contains('out')) move(); }, 650);
      setTimeout(() => open(false), 1050);
    });
    intro.addEventListener('pointerdown', () => open(true));
  }

  const snd = (() => {
    let ac = null, master = null, noise = null, on = store.get('bmo-lyd') !== '0';
    const init = () => {
      if (!ac) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return;
        ac = new C();
        master = ac.createGain();
        master.gain.value = on ? 0.5 : 0;
        master.connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === 'suspended') ac.resume();
    };
    const ok = () => ac && on;
    const tone = (type, f0, f1, dur, vol, delay = 0) => {
      const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + dur + 0.02);
    };
    const hiss = (dur, f, q, vol, delay = 0, type = 'bandpass') => {
      const t = ac.currentTime + delay, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noise;
      fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(fl); fl.connect(g); g.connect(master);
      s.start(t, Math.random() * 0.5, dur + 0.05);
    };
    return {
      init,
      get on() { return on; },
      toggle() {
        on = !on;
        store.set('bmo-lyd', on ? '1' : '0');
        init();
        if (master) master.gain.value = on ? 0.5 : 0;
        return on;
      },
      crunch() { if (ok()) for (let i = 0; i < 4; i++) hiss(R(0.05, 0.09), R(1800, 3600), 1.2, R(0.35, 0.6), i * R(0.025, 0.045)); },
      plop(v = 0.45) { if (ok()) tone('sine', R(520, 640), 170, 0.14, v); },
      av() { if (ok()) { tone('square', 320, 110, 0.28, 0.12); hiss(0.12, 400, 0.8, 0.3, 0, 'lowpass'); } },
      swat() { if (ok()) { hiss(0.18, 1200, 0.6, 0.35); tone('triangle', 900, 300, 0.12, 0.12); } },
      gold() { if (ok()) [784, 988, 1175, 1568].forEach((f, i) => tone('triangle', f, f * 1.01, 0.18, 0.22, i * 0.06)); },
      combo() { if (ok()) [660, 880].forEach((f, i) => tone('square', f, f, 0.09, 0.08, i * 0.07)); },
      over() { if (ok()) [523, 392, 262].forEach((f, i) => tone('triangle', f, f * 0.98, 0.3, 0.2, i * 0.16)); },
      storm() { if (ok()) { hiss(1.4, 300, 0.5, 0.4, 0, 'lowpass'); [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.2, 0.18, i * 0.07)); } },
      boom(c) { if (ok()) { hiss(0.6 + c * 0.6, 260, 0.6, 0.5 + c * 0.3, 0, 'lowpass'); tone('sine', 160, 40, 0.5, 0.5); for (let i = 0; i < 3; i++) hiss(0.08, R(1800, 3200), 1.2, 0.4, 0.05 + i * 0.04); } },
      tone(...a) { if (ok()) tone(...a); },
      hiss(...a) { if (ok()) hiss(...a); },
      charge() {
        if (!ok()) return () => {};
        const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(180, t);
        o.frequency.exponentialRampToValueAtTime(950, t + 1.5);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.15);
        o.connect(g); g.connect(master); o.start(t);
        return () => { const e = ac.currentTime; g.gain.cancelScheduledValues(e); g.gain.setValueAtTime(g.gain.value, e); g.gain.exponentialRampToValueAtTime(0.0001, e + 0.06); o.stop(e + 0.08); };
      }
    };
  })();

  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

  function bake(img, tint) {
    const c = document.createElement('canvas');
    c.width = SW; c.height = SH;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, SW, SH);
    if (tint) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = tint;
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
    const n = Math.round(clamp(W * H / 70000, 6, 14));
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

  function pop(x, y, txt, col = '#E0501D') { pops.push({ x, y, txt, col, t: 0 }); }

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
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    for (const [x, y, rr] of circ) { g.moveTo(x + rr, y); g.arc(x, y, rr, 0, Math.PI * 2); }
    g.fill();
    g.globalCompositeOperation = 'source-atop';
    for (const [col, lw] of [['#F6E2B8', SW * 0.05], [INK, SW * 0.022]]) {
      g.strokeStyle = col; g.lineWidth = lw;
      for (const [x, y, rr] of circ) { g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.stroke(); }
    }
    g.globalCompositeOperation = 'source-over';
    b.bites++; b.pop = 1;
    snd.crunch();
    burst(px, py, 9, BREAD);
    if (b.bites >= 3) { b.die = 0.001; burst(b.x, b.y, 22, BREAD, 1.2); }
  }

  function startStorm() {
    if (storm.on || mode !== 'idle' || !sprites.length) return;
    Object.assign(storm, { on: true, drain: false, t: 0, acc: 0, buns: [] });
    storm.heap = new Float32Array(Math.ceil(W / storm.col) + 2).fill(H);
    storm.left = Math.round(clamp(W * H / 2500, 120, 320));
    storm.rate = storm.left / 3.5;
    root.classList.add('storm');
    snd.storm();
  }

  function updateStorm(dt) {
    storm.t += dt;
    const sm = W < 600;
    if (!storm.drain) {
      storm.acc += dt * storm.rate;
      while (storm.acc >= 1 && storm.left > 0) {
        storm.acc--; storm.left--;
        storm.buns.push({ s: pick(sprites), w: R(sm ? 34 : 42, sm ? 62 : 84), x: R(0, W), y: -R(40, 260), vy: R(250, 450), r: R(-3, 3), vr: R(-4, 4), f: Math.random() < 0.5 ? -1 : 1, land: false });
      }
      if (storm.t > 8) {
        storm.drain = true;
        for (const b of storm.buns) { b.land = false; b.vy = R(0, 120); b.vr = R(-2, 2); }
      }
    }
    const end = storm.heap.length - 1;
    for (const b of storm.buns) {
      if (b.land) continue;
      b.vy += 900 * dt; b.y += b.vy * dt; b.r += b.vr * dt;
      if (storm.drain) continue;
      const half = b.w * 0.38, c0 = clamp(Math.floor((b.x - half) / storm.col), 0, end), c1 = clamp(Math.floor((b.x + half) / storm.col), 0, end);
      let top = H;
      for (let c = c0; c <= c1; c++) top = Math.min(top, storm.heap[c]);
      const hb = b.w * AR * 0.42;
      if (b.y + hb < top) continue;
      b.y = top - hb; b.land = true;
      b.r = Math.round(b.r / Math.PI) * Math.PI + R(-0.3, 0.3);
      const nt = Math.max(H * 0.3, top - b.w * AR * 0.6);
      for (let c = Math.max(0, c0 - 2); c <= Math.min(end, c1 + 2); c++) storm.heap[c] = Math.min(storm.heap[c], c < c0 || c > c1 ? nt + b.w * AR * 0.5 : nt);
      if (now - plopT > 90 && Math.random() < 0.3) { plopT = now; snd.plop(0.12); }
    }
    storm.buns = storm.buns.filter(b => b.y - b.w < H + 20);
    if (storm.drain && !storm.buns.length) { storm.on = false; root.classList.remove('storm'); }
  }

  function resize() {
    W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    plate.w = clamp(W * 0.3, 118, 170);
    plate.y = H - Math.max(70, H * 0.11);
    plate.x = clamp(plate.x || W / 2, plate.w / 2, W - plate.w / 2);
    if (sprites.length) ambFill();
    if (storm.on && storm.heap) { storm.drain = true; for (const b of storm.buns) b.land = false; }
    if (mod && mod.resize) mod.resize();
  }

  function setLives(n) {
    const m = Math.max(3, n);
    while (livesEl.children.length < m) livesEl.append(document.createElement('i'));
    while (livesEl.children.length > m) livesEl.lastElementChild.remove();
    [...livesEl.children].forEach((el, i) => el.classList.toggle('lost', i >= n));
    livesEl.setAttribute('aria-label', `${n} liv tilbage`);
  }

  function setCombo() { comboEl.hidden = !G || G.streak < 10; }

  function start(id) {
    snd.init();
    if (mod) mod.stop();
    cur = id; mod = mods[id] || null; mode = 'play'; paused = false;
    const game = G = { id, t: 0, next: 0.7, score: 0, lives: 3, streak: 0, slow: 0, buns: [], token: null };
    api({ action: 'start', game: id }).then(d => { game.token = d.token; }).catch(() => {});
    plate.x = W / 2; plate.bump = 0; plate.shake = 0;
    if (storm.on) { storm.drain = true; for (const b of storm.buns) b.land = false; }
    root.classList.add('playing');
    over.hidden = true; pauseEl.hidden = true; hud.hidden = false;
    scoreEl.textContent = '0'; statEl.hidden = true; statEl.classList.remove('warn');
    livesEl.hidden = id !== 'fang' && id !== 'brud';
    setLives(3); setCombo();
    hint.innerHTML = GAMES[id].hint;
    hint.style.top = id === 'slange' ? '27%' : id === 'brud' ? '60%' : '';
    hint.hidden = true; void hint.offsetWidth; hint.hidden = !GAMES[id].hint;
    if (mod) mod.start();
  }

  function back() {
    if (mod) mod.stop();
    mode = 'idle'; G = null; mod = null; drag = null; paused = false;
    root.classList.remove('playing');
    hud.hidden = true; over.hidden = true; hint.hidden = true; pauseEl.hidden = true; stage.hidden = true;
    stage.replaceChildren();
    amb.forEach(b => ambSpawn(b, false));
    openArcade(cur);
  }

  function pause(on) {
    if (mode !== 'play' || paused === on) return;
    paused = on;
    pauseEl.hidden = !on;
    for (const k in keys) delete keys[k];
    if (on) $('.go-on').focus({ preventScroll: true });
  }

  function gameOver() {
    if (mode !== 'play') return;
    mode = 'over';
    snd.over();
    const meta = GAMES[cur], key = `bmo-${cur}-rekord`;
    const best = +store.get(key) || 0, rec = G.score > best;
    if (rec) store.set(key, G.score);
    leadEl.textContent = meta.lead;
    resEl.textContent = `${G.score} ${G.score === 1 ? meta.one : meta.many}`;
    bestEl.textContent = rec && G.score > 0 ? 'Ny rekord!' : `Din rekord: ${Math.max(best, G.score)}`;
    form.hidden = G.score < 1;
    saved.hidden = true;
    nameIn.value = store.get('bmo-navn') || '';
    lb.mine = null; lb.data = null;
    loadBoard();
    setTimeout(() => {
      if (mode !== 'over') return;
      over.hidden = false;
      over.querySelector('.card').scrollTop = 0;
      if (fine) (form.hidden ? $('.again') : nameIn).focus({ preventScroll: true });
    }, 650);
  }

  function lose() {
    G.lives--; G.streak = 0; setLives(G.lives); setCombo();
    snd.av();
    livesEl.classList.remove('hit'); void livesEl.offsetWidth; livesEl.classList.add('hit');
    if (G.lives <= 0) gameOver();
  }

  function spawn() {
    const t = G.t, w = W < 600 ? 66 : 84;
    const pBurnt = t < 5 ? 0 : Math.min(0.3, 0.1 + t * 0.004);
    const pGold = t < 8 || G.buns.some(b => b.kind === 2 && b.st === 0) ? 0 : 0.045;
    const roll = Math.random(), kind = roll < pGold ? 2 : roll < pGold + pBurnt ? 1 : 0;
    const i = Math.random() * sprites.length | 0;
    G.buns.push({
      s: [sprites, burnt, golden][kind][i], kind, w, st: 0, t: 0,
      x: R(w * 0.6, W - w * 0.6), y: -w,
      vy: (200 + Math.min(t * 8, 340)) * (H / 800) * R(0.9, 1.15), vx: R(-30, 30),
      r: R(-0.4, 0.4), vr: R(-1.2, 1.2), f: Math.random() < 0.5 ? -1 : 1
    });
    G.next = Math.max(0.36, 1.05 - t * 0.011) * R(0.8, 1.2);
  }

  function swat(b, px) {
    b.st = 2; b.vx = (b.x < px ? -1 : 1) * R(500, 700); b.vy = -R(350, 500); b.vr = R(-14, 14);
    burst(b.x, b.y, 12, ASH, 1.2);
    snd.swat();
  }

  function caught(b, top) {
    b.st = 1; b.t = 0; b.dx = b.x - plate.x;
    if (b.kind === 1) {
      plate.shake = 1;
      burst(plate.x, top, 16, ASH, 1.1);
      pop(plate.x, top - 40, 'Av!');
      lose();
      return;
    }
    const m = G.streak >= 10 ? 2 : 1, pts = (b.kind === 2 ? 5 : 1) * m;
    G.streak++;
    G.score += pts;
    scoreEl.textContent = G.score;
    plate.bump = 1;
    if (b.kind === 2) {
      G.slow = 3;
      burst(b.x, top, 24, GOLD, 1.3);
      pop(b.x, top - 30, `+${pts}`, '#C98A00');
      snd.gold();
    } else {
      pop(b.x, top - 30, `+${pts}`);
      snd.plop();
    }
    if (G.streak === 10) { pop(W / 2, H * 0.3, 'Combo ×2!'); snd.combo(); }
    setCombo();
  }

  function updateGame(dt) {
    const gdt = dt * (G.slow > 0 ? 0.5 : 1);
    G.slow = Math.max(0, G.slow - dt);
    if (mode === 'play') {
      G.t += gdt;
      G.next -= gdt;
      if (G.next <= 0) spawn();
      const dir = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0);
      plate.x += dir * Math.min(760, W * 1.1) * dt;
    }
    plate.x = clamp(plate.x, plate.w / 2, W - plate.w / 2);
    plate.bump = Math.max(0, plate.bump - dt * 5);
    plate.shake = Math.max(0, plate.shake - dt * 2.5);
    const top = plate.y - plate.w * 0.1;
    for (const b of G.buns) {
      if (b.st === 0) {
        const prev = b.y + b.w * AR * 0.44;
        b.y += b.vy * gdt; b.x += b.vx * gdt; b.r += b.vr * gdt;
        if (b.x < b.w / 2 || b.x > W - b.w / 2) b.vx *= -1;
        const bottom = b.y + b.w * AR * 0.44;
        if (mode === 'play' && prev < top && bottom >= top && Math.abs(b.x - plate.x) < plate.w * 0.5 + b.w * 0.15) caught(b, top);
        else if (b.y - b.w > H) {
          b.st = 9;
          if (mode === 'play' && b.kind === 0) { pop(clamp(b.x, 40, W - 40), H - 40, 'Øv!'); lose(); }
        }
      } else if (b.st === 1) {
        b.t += dt;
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

  function sparkle(b) {
    ctx.save();
    ctx.fillStyle = '#FFE680'; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
    for (let k = 0; k < 3; k++) {
      const a = now * 0.003 + k * 2.1, x = b.x + Math.cos(a) * b.w * 0.62, y = b.y + Math.sin(a) * b.w * 0.42, s = 5 + Math.sin(now * 0.01 + k) * 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) { const rr = i % 2 ? s * 0.35 : s, q = i * Math.PI / 4; ctx.lineTo(x + Math.cos(q) * rr, y + Math.sin(q) * rr); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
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
    if (storm.on) updateStorm(dt);
    if (G && !mod && !paused) updateGame(dt);
    if (mod && !paused) mod.update(dt);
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
    for (const b of storm.buns) drawBun(b, 1, 1);
    if (G && !mod) {
      if (G.slow > 0) {
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
        g.addColorStop(0, 'rgba(255,196,40,0)');
        g.addColorStop(1, `rgba(255,196,40,${(Math.min(1, G.slow) * 0.35).toFixed(3)})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
      drawPlate();
      for (const b of G.buns) {
        const k = b.st === 1 ? 1 - b.t / 0.3 : 1;
        drawBun(b, k, b.kind === 1 && b.st === 1 ? k : 1);
        if (b.kind === 1 && b.st !== 1) smoke(b);
        if (b.kind === 2 && b.st === 0) sparkle(b);
      }
    }
    if (mod && mod.draw) mod.draw();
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
      ctx.fillStyle = p.col; ctx.fillText(p.txt, p.x, y);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  async function api(body) {
    const r = await fetch(body ? API : `${API}?g=${cur}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || 'fejl'); e.code = d.error; throw e; }
    return d;
  }

  function renderBoard() {
    tabs.forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === lb.tab)));
    const rows = lb.data && lb.data[lb.tab];
    list.replaceChildren();
    if (!rows || !rows.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = rows ? 'Ingen på listen endnu. Bliv den første.' : lb.err ? 'Listen kunne ikke hentes.' : 'Henter listen...';
      list.append(li);
      return;
    }
    rows.forEach((e, i) => {
      const li = document.createElement('li');
      if (lb.mine && e.n === lb.mine.n && e.s === lb.mine.s) li.className = 'me';
      for (const [cls, txt] of [['rk', `${i + 1}.`], ['nn', e.n], ['ss', String(e.s)]]) {
        const s = document.createElement('span');
        s.className = cls; s.textContent = txt;
        li.append(s);
      }
      list.append(li);
    });
  }

  function loadBoard() {
    lb.err = false;
    renderBoard();
    api().then(d => { if (!lb.mine) { lb.data = d; renderBoard(); } }).catch(() => { lb.err = true; renderBoard(); });
  }

  const cleanName = v => v.toUpperCase().replace(/[^A-ZÆØÅ]/g, '').slice(0, 3);
  const say = t => { saved.textContent = t; saved.hidden = false; };

  nameIn.addEventListener('input', () => { const v = cleanName(nameIn.value); if (v !== nameIn.value) nameIn.value = v; });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const n = cleanName(nameIn.value);
    if (n.length !== 3) { say('Skriv tre bogstaver.'); nameIn.focus(); return; }
    if (!G || !G.token) { say('Scoren kunne ikke gemmes. Prøv igen.'); return; }
    const game = G;
    saveBtn.disabled = true;
    api({ action: 'submit', game: game.id, token: game.token, name: n, score: game.score }).then(d => {
      store.set('bmo-navn', n);
      game.token = null;
      lb.mine = { n, s: game.score };
      lb.data = d; lb.tab = 'day';
      form.hidden = true;
      say(d.rank ? `Gemt. Du er nr. ${d.rank} i dag.` : 'Gemt.');
      renderBoard();
    }).catch(err => {
      say({ name: 'De bogstaver går ikke. Prøv nogle andre.', rate: 'Rolig nu. Prøv igen om lidt.', score: 'Den score tror serveren ikke på.', token: 'Spillet er for gammelt til listen. Spil igen.' }[err.code] || 'Scoren kunne ikke gemmes. Prøv igen.');
    }).finally(() => { saveBtn.disabled = false; });
  });
  tabs.forEach(b => b.addEventListener('click', () => { lb.tab = b.dataset.tab; renderBoard(); }));

  const setSnd = () => { sndBtn.classList.toggle('off', !snd.on); sndBtn.setAttribute('aria-pressed', String(snd.on)); };
  sndBtn.addEventListener('click', () => { snd.toggle(); setSnd(); if (snd.on) snd.plop(); });
  setSnd();

  addEventListener('pointerdown', e => {
    snd.init();
    if (e.target.closest('a, button, input, .over, .pause, .plist, .logo, .intro')) return;
    const x = e.clientX, y = e.clientY;
    if (mode === 'idle') {
      for (let i = amb.length - 1; i >= 0; i--) if (!amb[i].die && hit(amb[i], x, y, 1.1)) return bite(amb[i], x, y);
      return;
    }
    if (mode !== 'play' || paused) return;
    if (mod) { if (mod.down) mod.down(e); return; }
    const k = e.pointerType === 'mouse' ? 1.15 : 1.5;
    for (let i = G.buns.length - 1; i >= 0; i--) {
      const b = G.buns[i];
      if (b.kind === 1 && b.st === 0 && hit(b, x, y, k)) return swat(b, x);
    }
    if (e.pointerType !== 'mouse') drag = { id: e.pointerId, x };
  });

  addEventListener('pointermove', e => {
    const x = e.clientX, y = e.clientY;
    if (mode === 'play' && !paused) {
      if (mod) { if (mod.move) mod.move(e); }
      else if (e.pointerType === 'mouse') plate.x = x;
      else if (drag && drag.id === e.pointerId) { plate.x += (x - drag.x) * 1.3; drag.x = x; }
    }
    if (e.pointerType !== 'mouse') return;
    const hot = mode === 'idle' ? amb.some(b => !b.die && hit(b, x, y, 1.1)) : mode === 'play' && !mod && G.buns.some(b => b.kind === 1 && b.st === 0 && hit(b, x, y, 1.15));
    root.style.cursor = hot ? 'pointer' : '';
  });

  const endDrag = e => { if (drag && drag.id === e.pointerId) drag = null; if (mod && mod.up) mod.up(e); };
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);

  addEventListener('keydown', e => {
    snd.init();
    if (mode === 'idle') {
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        typed = (typed + e.key.toLowerCase()).slice(-3);
        if (typed === 'bmo') { typed = ''; startStorm(); }
      }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); return mode === 'play' ? pause(!paused) : back(); }
    if (mode !== 'play') return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'p') return pause(!paused);
    if (paused) return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's', ' '].includes(k)) { keys[k] = true; e.preventDefault(); }
    if (mod && mod.key && !e.repeat) mod.key(k);
  });
  addEventListener('keyup', e => { delete keys[e.key.length === 1 ? e.key.toLowerCase() : e.key]; });
  addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
  addEventListener('resize', resize);

  logo.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || still) return;
    const r = logo.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    logo.style.setProperty('--ry', `${x * 22}deg`);
    logo.style.setProperty('--rx', `${-y * 22}deg`);
  });
  logo.addEventListener('pointerleave', () => { logo.style.removeProperty('--rx'); logo.style.removeProperty('--ry'); });
  const logoCrumbs = (x0, y0, n, spread) => {
    for (let i = 0; i < n; i++) {
      const c = document.createElement('i');
      c.className = 'crumb'; c.style.background = pick(BREAD); c.style.left = `${x0}px`; c.style.top = `${y0}px`;
      logo.append(c);
      const a = R(-Math.PI * 0.95, -Math.PI * 0.05), v = R(50, 120) * spread, dx = Math.cos(a) * v, dy = Math.sin(a) * v;
      c.animate([
        { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
        { transform: `translate(${dx}px,${dy}px) rotate(${R(-360, 360)}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${dx * 1.4}px,${dy + 140}px) rotate(${R(-720, 720)}deg)`, opacity: 0 }
      ], { duration: R(700, 1000), easing: 'cubic-bezier(.2,.6,.4,1)' }).onfinish = () => c.remove();
    }
  };
  const squish = () => { logo.classList.remove('squish'); void logo.offsetWidth; logo.classList.add('squish'); };

  const boomBox = $('.boom');
  function explode(c) {
    const l = logo.getBoundingClientRect(), cx = l.left + l.width / 2, cy = l.top + l.height / 2;
    const n = Math.round(6 + 34 * c), gr = 1600, dur = 1.6, steps = 16;
    for (let i = 0; i < n; i++) {
      const img = document.createElement('img'), w = R(40, 90);
      img.src = `assets/bun-${1 + (Math.random() * 6 | 0)}.svg`;
      img.alt = '';
      img.style.cssText = `left:${cx}px;top:${cy}px;width:${w}px;margin:${-w * AR / 2}px 0 0 ${-w / 2}px`;
      boomBox.append(img);
      const a = R(-Math.PI, 0) + R(-0.4, 0.4), v = R(400, 700 + 600 * c), vx = Math.cos(a) * v, vy = Math.sin(a) * v - 150, vr = R(-720, 720), f = Math.random() < 0.5 ? -1 : 1;
      const frames = [];
      for (let k = 0; k <= steps; k++) {
        const t = dur * k / steps;
        frames.push({ transform: `translate(${vx * t}px,${vy * t + 0.5 * gr * t * t}px) rotate(${vr * t}deg) scale(${f * (0.4 + Math.min(1, k / 3) * 0.6)},${0.4 + Math.min(1, k / 3) * 0.6})` });
      }
      img.animate(frames, { duration: dur * 1000, easing: 'linear' }).onfinish = () => img.remove();
    }
    logoCrumbs(l.width / 2, l.height / 2, 30, 2);
    squish();
    snd.boom(c);
  }

  const charge = { on: false, t0: 0, c: 0, raf: 0, stop: null, skipClick: false, id: null };
  const chargeTick = t => {
    const held = t - charge.t0;
    if (held > 220) {
      if (!charge.on) { charge.on = true; logo.classList.add('charging'); charge.stop = snd.charge(); }
      charge.c = clamp((held - 220) / 1300, 0, 1);
      const j = charge.c * 6;
      logo.style.setProperty('--s', String(1 + charge.c * 0.25));
      logo.style.setProperty('--c', String(charge.c));
      logo.style.setProperty('--tx', `${R(-j, j)}px`);
      logo.style.setProperty('--ty', `${R(-j, j)}px`);
    }
    charge.raf = requestAnimationFrame(chargeTick);
  };
  const chargeEnd = fire => {
    if (charge.id === null) return;
    cancelAnimationFrame(charge.raf);
    charge.id = null;
    if (charge.stop) { charge.stop(); charge.stop = null; }
    for (const k of ['--s', '--c', '--tx', '--ty']) logo.style.removeProperty(k);
    logo.classList.remove('charging');
    if (charge.on) { charge.skipClick = true; if (fire) explode(charge.c); }
    charge.on = false; charge.c = 0;
  };
  logo.addEventListener('pointerdown', e => {
    if (still || charge.id !== null) return;
    charge.id = e.pointerId; charge.t0 = performance.now(); charge.skipClick = false;
    try { logo.setPointerCapture(e.pointerId); } catch (err) {}
    charge.raf = requestAnimationFrame(chargeTick);
  });
  logo.addEventListener('pointerup', e => { if (e.pointerId === charge.id) chargeEnd(true); });
  logo.addEventListener('pointercancel', e => { if (e.pointerId === charge.id) chargeEnd(false); });
  logo.addEventListener('contextmenu', e => e.preventDefault());

  logo.addEventListener('click', e => {
    if (charge.skipClick) { charge.skipClick = false; return; }
    const tnow = performance.now();
    taps = tnow - tapT > 1200 ? 1 : taps + 1;
    tapT = tnow;
    if (taps >= 10) { taps = 0; startStorm(); }
    snd.plop(0.3);
    if (still) return;
    squish();
    const r = logo.getBoundingClientRect();
    logoCrumbs(e.clientX - r.left, e.clientY - r.top, 14, 1);
  });

  const title0 = document.title, icon = document.querySelector('link[rel="icon"]'), icon0 = icon ? icon.href : '';
  let sadIcon = '', welcomeT = 0;
  const makeSad = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.drawImage(sprites[0], 0, 12, 64, 64 * AR);
    g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 3; g.lineCap = 'round';
    for (const x of [24, 40]) { g.beginPath(); g.arc(x, 22, 3.2, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.moveTo(18, 17); g.lineTo(26, 14); g.moveTo(46, 17); g.lineTo(38, 14); g.stroke();
    g.beginPath(); g.arc(32, 33, 6, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
    g.fillStyle = '#5BB8E8';
    g.beginPath(); g.moveTo(21, 25); g.quadraticCurveTo(16, 32, 21, 35); g.quadraticCurveTo(26, 32, 21, 25); g.fill();
    return c.toDataURL('image/png');
  };
  document.addEventListener('visibilitychange', () => {
    clearTimeout(welcomeT);
    if (document.hidden) {
      pause(true);
      document.title = 'Kom tilbage, bollen bliver kold';
      if (icon && sprites.length) icon.href = sadIcon || (sadIcon = makeSad());
    } else {
      document.title = 'Velkommen tilbage!';
      if (icon) icon.href = icon0;
      welcomeT = setTimeout(() => { document.title = title0; }, 2500);
    }
  });

  const aim = (dlg, btn) => {
    const r = btn ? btn.getBoundingClientRect() : null, ok = r && r.width;
    dlg.style.setProperty('--fx', `${ok ? Math.round(r.left + r.width / 2 - innerWidth / 2) : 0}px`);
    dlg.style.setProperty('--fy', `${ok ? Math.round(r.top + r.height / 2 - innerHeight / 2) : 40}px`);
  };
  const openDlg = (dlg, btn) => {
    if (dlg.open) return;
    dlg.classList.remove('closing', 'going');
    aim(dlg, btn);
    dlg.showModal();
  };
  const shutDlg = (dlg, btn, go) => {
    if (!dlg.open || dlg.classList.contains('closing') || dlg.classList.contains('going')) return;
    if (still) { dlg.close(); return; }
    aim(dlg, btn);
    dlg.classList.add(go ? 'going' : 'closing');
    setTimeout(() => { dlg.classList.remove('closing', 'going'); dlg.close(); }, go ? 470 : 570);
  };
  const songBtn = $('.song'), shelf = $('#sange'), tracks = [...shelf.querySelectorAll('.track')], tune = new Audio();
  const seekEl = document.createElement('div'), times = document.createElement('div');
  seekEl.className = 'seek';
  seekEl.tabIndex = 0;
  seekEl.setAttribute('role', 'slider');
  seekEl.setAttribute('aria-label', 'Spol i sangen');
  seekEl.setAttribute('aria-valuemin', '0');
  seekEl.append(document.createElement('i'));
  times.className = 'times';
  times.setAttribute('aria-hidden', 'true');
  times.append(document.createElement('span'), document.createElement('span'));
  let track = null, scrub = null;
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const showT = () => {
    const d = tune.duration || 0, c = Math.min(d, scrub ? scrub.t : tune.currentTime || 0);
    seekEl.style.setProperty('--t', d ? c / d : 0);
    times.firstChild.textContent = fmt(c);
    times.lastChild.textContent = d ? `−${fmt(d - c)}` : '';
    seekEl.setAttribute('aria-valuemax', String(Math.round(d)));
    seekEl.setAttribute('aria-valuenow', String(Math.round(c)));
    seekEl.setAttribute('aria-valuetext', `${fmt(c)} af ${fmt(d)}`);
  };
  const seekAt = e => { const r = seekEl.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * tune.duration; };
  const unscrub = (e, keep) => {
    if (!scrub || scrub.id !== e.pointerId) return;
    if (keep) tune.currentTime = scrub.t;
    scrub = null;
    seekEl.classList.remove('drag');
    showT();
  };
  seekEl.addEventListener('pointerdown', e => {
    if (!tune.duration) return;
    e.preventDefault();
    try { seekEl.setPointerCapture(e.pointerId); } catch (err) {}
    scrub = { id: e.pointerId, t: seekAt(e) };
    seekEl.classList.add('drag');
    showT();
  });
  seekEl.addEventListener('pointermove', e => { if (scrub && scrub.id === e.pointerId) { scrub.t = seekAt(e); showT(); } });
  seekEl.addEventListener('pointerup', e => unscrub(e, true));
  seekEl.addEventListener('pointercancel', e => unscrub(e, false));
  seekEl.addEventListener('keydown', e => {
    const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -15, PageUp: 15 }[e.key];
    if (!tune.duration || (step === undefined && e.key !== 'Home' && e.key !== 'End')) return;
    e.preventDefault();
    tune.currentTime = e.key === 'Home' ? 0 : e.key === 'End' ? tune.duration - 0.5 : clamp(tune.currentTime + step, 0, tune.duration - 0.25);
    showT();
  });
  const mark = () => { songBtn.classList.toggle('on', !tune.paused); tracks.forEach(t => t.setAttribute('aria-pressed', String(t === track && !tune.paused))); };
  const cue = t => {
    if (t === track && !tune.paused) return tune.pause();
    if (t !== track) {
      track = t;
      tune.src = t.dataset.src;
      for (const li of shelf.querySelectorAll('li.cur')) li.classList.remove('cur');
      t.parentElement.classList.add('cur');
      t.parentElement.append(seekEl, times);
      showT();
    }
    tune.play().catch(mark);
  };
  tracks.forEach(t => t.addEventListener('click', () => cue(t)));
  tune.addEventListener('play', mark);
  tune.addEventListener('pause', mark);
  tune.addEventListener('timeupdate', showT);
  tune.addEventListener('durationchange', showT);
  tune.addEventListener('ended', () => { const next = tracks[tracks.indexOf(track) + 1]; if (next) cue(next); });
  songBtn.addEventListener('click', () => openDlg(shelf, songBtn));
  shelf.addEventListener('click', e => { if (e.target === shelf || e.target.closest('.shut')) shutDlg(shelf, songBtn); });
  shelf.addEventListener('cancel', e => { e.preventDefault(); shutDlg(shelf, songBtn); });

  const kit = {
    ctx, snd, stage, keys, still, fine, store, sprites, burnt, golden, AR, INK, BREAD, ASH, GOLD, R, pick, clamp, burst, pop, drawBun,
    get W() { return W; }, get H() { return H; }, get now() { return now; },
    get top() { return hud.getBoundingClientRect().bottom; },
    score(n) { if (G) { G.score = n; scoreEl.textContent = n; } },
    lives(n) { setLives(n); },
    hit() { livesEl.classList.remove('hit'); void livesEl.offsetWidth; livesEl.classList.add('hit'); },
    stat(t, warn) { statEl.hidden = !t; statEl.textContent = t || ''; statEl.classList.toggle('warn', !!warn); },
    end() { gameOver(); }
  };
  window.bmoSpil = {};
  const need = id => id === 'fang' || mods[id] ? Promise.resolve() : new Promise((ok, no) => {
    const el = document.createElement('script');
    el.src = `assets/spil/${id}.js?v=${V}`;
    el.onload = () => { const f = window.bmoSpil[id]; if (f) { mods[id] = f(kit); ok(); } else no(); };
    el.onerror = no;
    document.head.append(el);
  });
  const arcade = $('#spil'), gameRows = [...arcade.querySelectorAll('.gm')];
  function openArcade(id) {
    for (const b of gameRows) {
      const best = +store.get(`bmo-${b.dataset.spil}-rekord`) || 0;
      b.querySelector('span').textContent = best ? `Rekord ${best}` : '';
    }
    openDlg(arcade, playBtn);
    const row = gameRows.find(b => b.dataset.spil === id);
    if (row) row.focus({ preventScroll: true });
  }
  for (const d of [shelf, arcade]) d.querySelectorAll('li, .plist-more').forEach((el, i) => el.style.setProperty('--n', i));
  arcade.addEventListener('click', e => { if (e.target === arcade || e.target.closest('.shut')) shutDlg(arcade, playBtn); });
  arcade.addEventListener('cancel', e => { e.preventDefault(); shutDlg(arcade, playBtn); });
  gameRows.forEach(b => b.addEventListener('click', () => {
    if (b.disabled) return;
    b.disabled = true;
    need(b.dataset.spil).then(() => { shutDlg(arcade, playBtn, true); start(b.dataset.spil); }).catch(() => {}).finally(() => { b.disabled = false; });
  }));

  playBtn.addEventListener('click', () => openArcade());
  $('.again').addEventListener('click', () => start(cur));
  $('.back').addEventListener('click', back);
  $('.x').addEventListener('click', () => pause(true));
  $('.go-on').addEventListener('click', () => pause(false));
  $('.quit').addEventListener('click', back);

  console.log('%c' + String.raw`
 ____   __  __    ___
| __ ) |  \/  |  / _ \
|  _ \ | |\/| | | | | |
| |_) || |  | | | |_| |
|____/ |_|  |_|  \___/
`, 'color:#FF632C;font:700 14px/1.15 monospace');
  console.log('%cHej udvikler.', 'font:700 18px system-ui,sans-serif;color:#2B1D14');
  console.log('%cDu har fundet bagdøren til bageriet. Skriv det hemmelige ord på siden for en overraskelse: tre bogstaver, du kender dem allerede.\nPå mobilen: tryk ti gange hurtigt på logoet.\nOg highscoren? Serveren tjekker hver eneste score, så snyd med måde.', 'font:13px/1.6 system-ui,sans-serif;color:#6B5A4C');

  Promise.all([1, 2, 3, 4, 5, 6].map(i => load(`assets/bun-${i}.svg`))).then(imgs => {
    for (const img of imgs) {
      sprites.push(bake(img));
      burnt.push(bake(img, 'rgba(40,20,8,.62)'));
      golden.push(bake(img, 'rgba(255,200,30,.5)'));
    }
    resize();
    if (document.fonts) document.fonts.load('36px "Caveat Brush"');
    requestAnimationFrame(t => { last = t; frame(t); });
  }).catch(() => { playBtn.hidden = true; });
  resize();
})();
