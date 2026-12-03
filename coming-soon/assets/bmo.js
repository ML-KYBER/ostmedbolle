(() => {
  const $ = s => document.querySelector(s);
  const tt = window.trustedTypes
    ? trustedTypes.createPolicy('bmo', {
        createHTML: s => s,
        createScriptURL: u => {
          if (/^assets\/spil\/[a-z]+\.js\?v=\d+$/.test(u)) return u;
          throw new TypeError('script url');
        },
      })
    : null;
  const html = s => (tt ? tt.createHTML(s) : s);
  const root = document.documentElement;
  const cv = $('.rain'),
    ctx = cv.getContext('2d'),
    lights = $('.lights'),
    lc = lights.getContext('2d');
  const hud = $('.hud'),
    scoreEl = $('.score'),
    comboEl = $('.combo'),
    livesEl = $('.lives'),
    hint = $('.hint'),
    statEl = $('.stat'),
    stage = $('.stage'),
    pauseEl = $('.pause');
  const over = $('.over'),
    leadEl = $('.over .lead'),
    resEl = $('.res'),
    bestEl = $('.best'),
    playBtn = $('.play'),
    logo = $('.logo');
  const form = $('.save'),
    nameIn = $('.nm'),
    saveBtn = $('.save button'),
    saved = $('.saved'),
    list = $('.board ol');
  const tabs = [...document.querySelectorAll('.tab')],
    sndBtn = $('.snd');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const AR = 0.71,
    SW = 280,
    SH = Math.round(SW * AR),
    INK = '#2B1D14',
    API = 'api/score.php';
  const BREAD = ['#D9A066', '#C98443', '#F3D9A4', '#FFB43F'],
    ASH = ['#3B2A20', '#5A4636', '#7A6A5C'],
    GOLD = ['#FFD54A', '#FFB43F', '#FFF1B8', '#E8A21A'];
  const DISCO = [
      [255, 62, 165],
      [46, 230, 255],
      [182, 255, 59],
      [255, 213, 74],
      [155, 92, 255],
      [255, 138, 31],
    ],
    DUR = 10;
  const R = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const store = {
    get: k => {
      try {
        return localStorage.getItem(k);
      } catch (e) {
        return null;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, v);
      } catch (e) {}
    },
  };
  let W = 0,
    H = 0,
    dpr = 1,
    last = 0,
    now = 0,
    mode = 'idle',
    ambA = 1,
    G = null,
    drag = null,
    typed = '',
    taps = 0,
    tapT = 0;
  const sprites = [],
    burnt = [],
    golden = [],
    amb = [],
    crumbs = [],
    pops = [],
    keys = {};
  const plate = { x: 0, y: 0, w: 140, bump: 0, shake: 0 };
  const disco = {
    on: false,
    t0: 0,
    t: 0,
    beat: 0,
    bi: -1,
    env: 0,
    by: 60,
    balls: [],
    music: null,
    specks: [],
  };
  const lb = { tab: 'day', data: null, err: false, mine: null };
  const V =
    (document.currentScript && new URL(document.currentScript.src).searchParams.get('v')) || '1';
  const GAMES = {
    fang: {
      lead: 'Du fangede',
      one: 'bolle',
      many: 'boller',
      hint: 'Fang bollerne på tallerkenen.<br>Tryk de brændte væk.<br>Guld giver +5.',
    },
    slange: {
      lead: 'Slangen spiste',
      one: 'ost',
      many: 'oste',
      hint:
        (fine ? 'Styr med piletasterne.' : 'Swipe for at styre.') +
        '<br>Spis osten, guld giver +5.<br>Undgå kanten og de brændte.',
    },
    ost: {
      lead: 'Du stablede',
      one: 'skive',
      many: 'skiver',
      hint: 'Tryk for at lægge skiven.<br>Det, der stikker ud, falder af.<br>Ramt plet giver +2.',
    },
    vende: { lead: 'Du fik', one: 'point', many: 'point', hint: '' },
    brud: {
      lead: 'Du fik',
      one: 'point',
      many: 'point',
      hint:
        (fine
          ? 'Styr tallerkenen med musen.<br>Klik for at sende bollen.'
          : 'Træk for at styre tallerkenen.<br>Tryk for at sende bollen.') +
        '<br>Knus alle osteklodser.',
    },
  };
  const mods = {};
  let cur = 'fang',
    mod = null,
    paused = false;

  const snd = (() => {
    let ac = null,
      master = null,
      noise = null,
      waking = null,
      on = store.get('bmo-lyd') !== '0';
    const make = () => {
      if (ac) return;
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      ac = new C();
      master = ac.createGain();
      master.gain.value = on ? 0.5 : 0;
      master.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    };
    const init = () => {
      make();
      if (!ac) return Promise.resolve();
      if (ac.state === 'running') return Promise.resolve();
      return (
        waking ||
        (waking = ac
          .resume()
          .catch(() => {})
          .finally(() => {
            waking = null;
          }))
      );
    };
    make();
    const ok = () => ac && on;
    const tone = (type, f0, f1, dur, vol, delay = 0, out = master) => {
      const t = ac.currentTime + delay,
        o = ac.createOscillator(),
        g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(t + dur + 0.02);
    };
    const hiss = (dur, f, q, vol, delay = 0, type = 'bandpass', out = master) => {
      const t = ac.currentTime + delay,
        s = ac.createBufferSource(),
        fl = ac.createBiquadFilter(),
        g = ac.createGain();
      s.buffer = noise;
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(fl);
      fl.connect(g);
      g.connect(out);
      s.start(t, Math.random() * 0.5, dur + 0.05);
    };
    return {
      init,
      get on() {
        return on;
      },
      get live() {
        return !!ok() && ac.state === 'running';
      },
      toggle() {
        on = !on;
        store.set('bmo-lyd', on ? '1' : '0');
        init();
        if (master) master.gain.value = on ? 0.5 : 0;
        return on;
      },
      crunch() {
        if (ok())
          for (let i = 0; i < 4; i++)
            hiss(R(0.05, 0.09), R(1800, 3600), 1.2, R(0.35, 0.6), i * R(0.025, 0.045));
      },
      plop(v = 0.45) {
        if (ok()) tone('sine', R(520, 640), 170, 0.14, v);
      },
      av() {
        if (ok()) {
          tone('square', 320, 110, 0.28, 0.12);
          hiss(0.12, 400, 0.8, 0.3, 0, 'lowpass');
        }
      },
      swat() {
        if (ok()) {
          hiss(0.18, 1200, 0.6, 0.35);
          tone('triangle', 900, 300, 0.12, 0.12);
        }
      },
      gold() {
        if (ok())
          [784, 988, 1175, 1568].forEach((f, i) =>
            tone('triangle', f, f * 1.01, 0.18, 0.22, i * 0.06),
          );
      },
      combo() {
        if (ok()) [660, 880].forEach((f, i) => tone('square', f, f, 0.09, 0.08, i * 0.07));
      },
      over() {
        if (ok())
          [523, 392, 262].forEach((f, i) => tone('triangle', f, f * 0.98, 0.3, 0.2, i * 0.16));
      },
      disco() {
        if (!ok()) return null;
        const bus = ac.createGain(),
          L = 0.06,
          B = 0.5;
        const roots = [110, 87.31, 130.81, 98, 110],
          chords = [
            [440, 523.25, 659.25],
            [349.23, 440, 523.25],
            [392, 523.25, 659.25],
            [392, 493.88, 587.33],
            [440, 523.25, 659.25],
          ];
        bus.connect(master);
        hiss(1.4, 7000, 0.5, 0.16, L, 'highpass', bus);
        tone('sawtooth', 220, 880, 0.5, 0.035, L, bus);
        for (let b = 0; b < 19; b++) {
          const t = L + b * B,
            bar = b >> 2,
            f = roots[bar];
          tone('sine', 180, 45, 0.3, 0.55, t, bus);
          hiss(0.02, 2500, 0.8, 0.12, t, 'bandpass', bus);
          hiss(0.09, 9000, 0.7, 0.11, t + B / 2, 'highpass', bus);
          for (const d of [0.25, 0.75]) hiss(0.025, 11000, 0.7, 0.045, t + B * d, 'highpass', bus);
          tone('triangle', f, f, 0.2, 0.22, t, bus);
          tone('square', f * 2, f * 2, 0.13, 0.045, t + B / 2, bus);
          if (b % 2) {
            hiss(0.13, 1500, 1.1, 0.28, t, 'bandpass', bus);
            hiss(0.05, 1500, 1.1, 0.2, t + 0.014, 'bandpass', bus);
            for (const n of chords[bar]) tone('square', n, n, 0.13, 0.03, t + B / 2, bus);
          }
          if (b % 8 === 7)
            for (const d of [0.25, 0.375]) tone('sine', 1000, 220, 0.2, 0.18, t + d, bus);
        }
        const e = L + 19 * B;
        tone('sawtooth', 260, 28, 0.55, 0.07, e, bus);
        tone('sine', 140, 24, 0.6, 0.35, e, bus);
        hiss(0.45, 800, 0.7, 0.14, e, 'lowpass', bus);
        return {
          lead: L + (ac.outputLatency || 0),
          stop() {
            const n = ac.currentTime;
            bus.gain.setValueAtTime(bus.gain.value, n);
            bus.gain.linearRampToValueAtTime(0, n + 0.08);
            setTimeout(() => bus.disconnect(), 200);
          },
        };
      },
      breathe() {
        if (!ok()) return () => {};
        const out = ac.createGain(),
          hum = ac.createOscillator(),
          hg = ac.createGain();
        out.gain.setValueAtTime(0.0001, ac.currentTime);
        out.gain.setTargetAtTime(1, ac.currentTime, 0.8);
        out.connect(master);
        hum.type = 'sine';
        hum.frequency.value = 52;
        hg.gain.value = 0.05;
        hum.connect(hg);
        hg.connect(out);
        hum.start();
        let alive = true,
          at = ac.currentTime + 0.5,
          tm = 0;
        const cycle = () => {
          if (!alive) return;
          const src = ac.createBufferSource(),
            f = ac.createBiquadFilter(),
            e = ac.createGain();
          src.buffer = noise;
          src.loop = true;
          f.type = 'bandpass';
          f.Q.value = 0.8;
          f.frequency.setValueAtTime(480, at);
          f.frequency.linearRampToValueAtTime(900, at + 1.1);
          f.frequency.linearRampToValueAtTime(360, at + 3.0);
          e.gain.setValueAtTime(0.0001, at);
          e.gain.exponentialRampToValueAtTime(0.08, at + 0.9);
          e.gain.exponentialRampToValueAtTime(0.006, at + 1.35);
          e.gain.exponentialRampToValueAtTime(0.06, at + 1.9);
          e.gain.exponentialRampToValueAtTime(0.0001, at + 3.2);
          src.connect(f);
          f.connect(e);
          e.connect(out);
          src.start(at);
          src.stop(at + 3.3);
          at += 4.6;
          tm = setTimeout(cycle, Math.max(100, (at - ac.currentTime - 1) * 1000));
        };
        cycle();
        return () => {
          if (!alive) return;
          alive = false;
          clearTimeout(tm);
          const n = ac.currentTime;
          out.gain.cancelScheduledValues(n);
          out.gain.setTargetAtTime(0.0001, n, 0.25);
          hum.stop(n + 1.5);
          setTimeout(() => out.disconnect(), 1800);
        };
      },
      boom(c) {
        if (ok()) {
          hiss(0.6 + c * 0.6, 260, 0.6, 0.5 + c * 0.3, 0, 'lowpass');
          tone('sine', 160, 40, 0.5, 0.5);
          for (let i = 0; i < 3; i++) hiss(0.08, R(1800, 3200), 1.2, 0.4, 0.05 + i * 0.04);
        }
      },
      tone(...a) {
        if (ok()) tone(...a);
      },
      hiss(...a) {
        if (ok()) hiss(...a);
      },
      charge() {
        if (!ok()) return () => {};
        const t = ac.currentTime,
          o = ac.createOscillator(),
          g = ac.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(180, t);
        o.frequency.exponentialRampToValueAtTime(950, t + 1.5);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.15);
        o.connect(g);
        g.connect(master);
        o.start(t);
        return () => {
          const e = ac.currentTime;
          g.gain.cancelScheduledValues(e);
          g.gain.setValueAtTime(g.gain.value, e);
          g.gain.exponentialRampToValueAtTime(0.0001, e + 0.06);
          o.stop(e + 0.08);
        };
      },
    };
  })();

  const load = src =>
    new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = no;
      i.src = src;
    });

  function bake(img, tint) {
    const c = document.createElement('canvas');
    c.width = SW;
    c.height = SH;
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
    b.s = pick(sprites);
    b.own = false;
    b.bites = 0;
    b.die = 0;
    b.pop = 0;
    b.x = R(-0.05, 1.05) * W;
    b.y = top && !still ? -b.w : R(0, H);
    b.vy = still ? 0 : 14 + b.w * 0.3;
    b.r = R(-0.5, 0.5);
    b.vr = still ? 0 : R(-0.25, 0.25);
    b.ph = R(0, 6.3);
    b.f = Math.random() < 0.5 ? -1 : 1;
    return b;
  }

  function ambFill() {
    const n = Math.round(clamp((W * H) / 70000, 6, 14));
    while (amb.length < n) amb.push(ambSpawn({}, false));
    amb.length = n;
    amb.sort((a, b) => a.w - b.w);
  }

  function local(b, px, py) {
    const dx = px - b.x,
      dy = py - b.y,
      c = Math.cos(b.r),
      s = Math.sin(b.r);
    return [(dx * c + dy * s) * b.f, -dx * s + dy * c];
  }

  function hit(b, px, py, k) {
    const [lx, ly] = local(b, px, py);
    return (lx / (b.w * 0.45 * k)) ** 2 + (ly / (b.w * AR * 0.46 * k)) ** 2 <= 1;
  }

  function burst(x, y, n, cols, sp = 1) {
    for (let i = 0; i < n; i++) {
      const a = R(-Math.PI * 0.95, -Math.PI * 0.05),
        v = R(80, 260) * sp;
      crumbs.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        r: R(0, 6.3),
        vr: R(-8, 8),
        s: R(2, 5),
        c: pick(cols),
        l: R(0.6, 1.1),
        t: 0,
      });
    }
  }

  function pop(x, y, txt, col = '#E0501D') {
    pops.push({ x, y, txt, col, t: 0 });
  }

  function bite(b, px, py) {
    if (!b.own) {
      const c = document.createElement('canvas');
      c.width = SW;
      c.height = SH;
      c.getContext('2d').drawImage(b.s, 0, 0);
      b.s = c;
      b.own = true;
    }
    const [lx, ly] = local(b, px, py);
    const ex = lx / (b.w * 0.45),
      ey = ly / (b.w * AR * 0.46);
    const a = Math.hypot(ex, ey) < 0.2 ? R(0, 6.3) : Math.atan2(ey, ex);
    const r = SW * 0.17,
      g = b.s.getContext('2d');
    const cx = SW / 2 + Math.cos(a) * (SW * 0.44 + r * 0.25),
      cy = SH / 2 + Math.sin(a) * (SH * 0.44 + r * 0.25);
    const circ = [[cx, cy, r * 0.8]];
    for (const k of [-0.95, -0.32, 0.32, 0.95])
      circ.push([
        cx + Math.cos(a + Math.PI + k) * r * 0.62,
        cy + Math.sin(a + Math.PI + k) * r * 0.62,
        r * 0.42,
      ]);
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    for (const [x, y, rr] of circ) {
      g.moveTo(x + rr, y);
      g.arc(x, y, rr, 0, Math.PI * 2);
    }
    g.fill();
    g.globalCompositeOperation = 'source-atop';
    for (const [col, lw] of [
      ['#F6E2B8', SW * 0.05],
      [INK, SW * 0.022],
    ]) {
      g.strokeStyle = col;
      g.lineWidth = lw;
      for (const [x, y, rr] of circ) {
        g.beginPath();
        g.arc(x, y, rr, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.globalCompositeOperation = 'source-over';
    b.bites++;
    b.pop = 1;
    snd.crunch();
    burst(px, py, 9, BREAD);
    if (b.bites >= 3) {
      b.die = 0.001;
      burst(b.x, b.y, 22, BREAD, 1.2);
    }
  }

  const crew = {
    main: $('main'),
    h1: $('h1'),
    img: $('.logo img'),
    ring: $('.ring'),
    btns: [...document.querySelectorAll('main .btn')],
  };
  const letters = (() => {
    const h = crew.h1,
      txt = h.textContent.trim(),
      out = [];
    h.setAttribute('aria-label', txt);
    h.textContent = '';
    txt.split(' ').forEach((word, wi) => {
      if (wi) h.append(' ');
      const w = document.createElement('span');
      w.className = 'w';
      w.setAttribute('aria-hidden', 'true');
      for (const ch of word) {
        const c = document.createElement('span');
        c.className = 'ch';
        c.textContent = ch;
        w.append(c);
        out.push(c);
      }
      h.append(w);
    });
    return out;
  })();
  const hopChar = (c, a, delay) =>
    setTimeout(() => {
      if (c.classList.contains('hop') && a < 1) return;
      c.style.setProperty('--a', a.toFixed(2));
      c.style.setProperty('--r', `${(Math.random() * 18 - 9).toFixed(1)}deg`);
      c.classList.remove('hop');
      void c.offsetWidth;
      c.classList.add('hop');
    }, delay);
  letters.forEach((c, i) => {
    c.addEventListener('animationend', () => c.classList.remove('hop'));
    c.addEventListener('pointerenter', e => {
      if (still || e.pointerType !== 'mouse' || c.classList.contains('hop')) return;
      hopChar(c, 1, 0);
      if (letters[i - 1]) hopChar(letters[i - 1], 0.45, 70);
      if (letters[i + 1]) hopChar(letters[i + 1], 0.45, 70);
    });
    c.addEventListener('pointerdown', e => {
      if (still || e.pointerType === 'mouse') return;
      letters.forEach((d, j) =>
        hopChar(d, Math.max(0.35, 1 - Math.abs(j - i) * 0.07), Math.abs(j - i) * 45),
      );
    });
  });
  const theme = $('meta[name="theme-color"]'),
    modeBtn = $('.mode'),
    logos = document.querySelectorAll('.logo img');
  let theme0 = theme ? theme.content : '';
  const setMode = dark => {
    root.classList.toggle('dark', dark);
    modeBtn.setAttribute('aria-pressed', String(dark));
    const src = `assets/bmo-logo${dark ? '-night.webp?v=2' : '.webp'}`;
    for (const im of logos) if (im.getAttribute('src') !== src) im.src = src;
    theme0 = dark ? '#141B2F' : '#F9F3E8';
    if (theme && !root.classList.contains('disco') && !root.classList.contains('deep'))
      theme.content = theme0;
  };
  setMode(root.classList.contains('dark'));
  const SUN =
    '<svg viewBox="-50 -50 100 100"><g class="b"><path class="rays" d="M0-37v-10M0 37v10M-37 0h-10M37 0h10M26.2-26.2l7.1-7.1M-26.2 26.2l-7.1 7.1M26.2 26.2l7.1 7.1M-26.2-26.2l-7.1-7.1"/><circle class="bun" r="30"/><path class="shine" d="M-19-9a21 21 0 0 1 12-12"/><ellipse class="seed" cx="4" cy="-16" rx="2.8" ry="1.5" transform="rotate(25 4 -16)"/><ellipse class="seed" cx="15" cy="-8" rx="2.8" ry="1.5" transform="rotate(-40 15 -8)"/><ellipse class="seed" cx="-5" cy="-5" rx="2.8" ry="1.5" transform="rotate(70 -5 -5)"/><ellipse class="seed" cx="10" cy="4" rx="2.8" ry="1.5" transform="rotate(5 10 4)"/></g></svg>';
  const MOON =
    '<svg viewBox="-50 -50 100 100"><g class="b"><circle class="ost" r="44"/><circle class="hole" cx="-15" cy="-15" r="9"/><circle class="hole" cx="16" cy="-6" r="6"/><circle class="hole" cx="-5" cy="17" r="7.5"/><circle class="hole" cx="21" cy="20" r="4"/><circle class="hole" cx="-27" cy="9" r="4.5"/></g></svg>';
  let turning = false;
  const turn = async dark => {
    turning = true;
    const sky = document.createElement('div'),
      orb = document.createElement('i'),
      t0 = performance.now();
    const until = ms => new Promise(res => setTimeout(res, ms - (performance.now() - t0)));
    const flip = async swap => {
      const half = logo.animate(
        { transform: ['translateY(0) rotateY(0deg)', 'translateY(-1.5rem) rotateY(90deg)'] },
        { duration: 420, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards', composite: 'add' },
      );
      await half.finished;
      swap();
      const back = logo.animate(
        { transform: ['translateY(-1.5rem) rotateY(-90deg)', 'translateY(0) rotateY(0deg)'] },
        { duration: 750, easing: 'cubic-bezier(.25,1.6,.45,1)', composite: 'add' },
      );
      half.cancel();
      await back.finished;
    };
    try {
      const W = innerWidth,
        H = innerHeight,
        r = logo.getBoundingClientRect(),
        P = [r.left + r.width / 2, r.top + r.height / 2];
      const pre = new Image();
      pre.src = `assets/bmo-logo${dark ? '-night.webp?v=2' : '.webp'}`;
      sky.className = dark ? 'sky' : 'sky am';
      sky.setAttribute('aria-hidden', 'true');
      sky.style.setProperty('--o', `${Math.round(r.width)}px`);
      sky.innerHTML = html('<i class="glow"></i>');
      orb.className = 'orb';
      orb.setAttribute('aria-hidden', 'true');
      orb.innerHTML = html(dark ? MOON : SUN);
      const glow = sky.firstChild;
      glow.style.translate = `${P[0]}px ${P[1]}px`;
      document.body.append(sky);
      root.classList.add(dark ? 'dusk' : 'dawn');
      glow.animate(
        [
          { opacity: 0, scale: 0.3, rotate: '0deg' },
          { opacity: 1, scale: 1, offset: 0.35 },
          { opacity: 1, offset: 0.7 },
          { opacity: 0, scale: 1.15, rotate: '50deg' },
        ],
        { delay: 350, duration: 2700, easing: 'ease-in-out' },
      );
      if (dark) {
        const stars = Array.from(
          { length: Math.round(Math.min(Math.max((W * H) / 50000, 10), 26)) },
          () => [Math.random() * W, Math.random() * H * 0.78],
        );
        stars
          .sort(
            (a, b) => Math.hypot(a[0] - P[0], a[1] - P[1]) - Math.hypot(b[0] - P[0], b[1] - P[1]),
          )
          .forEach(([x, y], i) => {
            const s = document.createElement('i');
            s.className = 'star';
            s.style.cssText = `translate:${Math.round(x)}px ${Math.round(y)}px;--z:${Math.round(6 + Math.random() * 12)}px;animation-delay:-${(Math.random() * 1.2).toFixed(2)}s`;
            sky.append(s);
            s.animate(
              [
                { scale: 0, rotate: '-90deg' },
                { scale: 1.35, rotate: '0deg', offset: 0.4 },
                { scale: 1, rotate: '0deg' },
              ],
              {
                delay: 900 + (i / stars.length) * 1100 + Math.random() * 150,
                duration: 650,
                easing: 'cubic-bezier(.3,.7,.4,1)',
                fill: 'forwards',
              },
            );
            s.animate(
              { scale: [1, 0] },
              {
                delay: 3000 + i * 15,
                duration: 450,
                easing: 'cubic-bezier(.5,0,.75,0)',
                fill: 'forwards',
              },
            );
          });
      }
      setTimeout(() => root.classList.remove('dusk', 'dawn'), 3000);
      await flip(() => logo.prepend(orb));
      await until(1600);
      setMode(dark);
      await until(2600);
      await Promise.race([pre.decode().catch(() => {}), new Promise(res => setTimeout(res, 250))]);
      await flip(() => orb.remove());
    } catch (e) {
      setMode(dark);
    } finally {
      sky.remove();
      orb.remove();
      root.classList.remove('dusk', 'dawn');
      turning = false;
    }
  };
  modeBtn.addEventListener('click', () => {
    if (turning)
      return void modeBtn.animate(
        { rotate: ['0deg', '-16deg', '13deg', '-8deg', '0deg'] },
        { duration: 420, easing: 'ease-out' },
      );
    const dark = !root.classList.contains('dark');
    store.set('bmo-mode', dark ? 'dark' : 'light');
    if (still) return setMode(dark);
    turn(dark);
  });
  const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;
  const hash = (a, b, c) => {
    const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const backOut = k => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;
  let speck = null;

  function fitDisco() {
    const l = logo.getBoundingClientRect(),
      r = clamp(Math.min(W, H) * 0.075, 26, 54);
    if (l.top - 10 >= r * 1.2)
      disco.balls = [[W / 2, Math.max(r + 10, Math.min(l.top - r - 6, H * 0.16)), r]];
    else {
      const sr = Math.max(18, Math.min(r, l.left / 2 - 8)),
        y = sr + Math.max(18, H * 0.05);
      disco.balls = [
        [l.left / 2, y, sr],
        [W - l.left / 2, y, sr],
      ];
    }
    disco.by = disco.balls[0][1];
  }

  function startDisco() {
    if (disco.on || mode !== 'idle') return;
    const m = tune.paused ? snd.disco() : null;
    Object.assign(disco, {
      on: true,
      t0: performance.now() + (m ? m.lead * 1000 : 0),
      t: 0,
      beat: 0,
      bi: -1,
      env: 0,
      music: m,
    });
    disco.specks = Array.from({ length: W < 600 ? 70 : 110 }, () => ({
      th: R(0, Math.PI * 2),
      ph: R(-0.3, 1.35),
      r: R(2.2, 5.5),
    }));
    fitDisco();
    lights.hidden = false;
    root.classList.add('disco');
    if (theme) theme.content = '#1B0E2E';
  }

  function hush() {
    if (disco.music) {
      disco.music.stop();
      disco.music = null;
    }
  }

  function discoOff() {
    if (!disco.on) return;
    hush();
    disco.on = false;
    disco.env = 0;
    root.classList.remove('disco');
    lights.hidden = true;
    for (const el of [crew.main, crew.h1, crew.img, crew.ring, ...crew.btns])
      for (const p of ['scale', 'rotate', 'translate', 'filter', 'color', 'textShadow'])
        el.style[p] = '';
    if (theme) theme.content = theme0;
  }

  function discoTick(t) {
    const s = (t - disco.t0) / 1000;
    if (s >= DUR) return discoOff();
    const e = clamp(Math.min(s, DUR - s) / 0.5, 0, 1),
      beat = Math.max(0, s) / 0.5,
      bi = Math.floor(beat);
    disco.t = s;
    disco.beat = beat;
    disco.env = e * e * (3 - 2 * e);
    if (s >= DUR - 0.5) root.classList.remove('disco');
    if (bi !== disco.bi) {
      disco.bi = bi;
      beatHit(bi, s >= DUR - 0.5);
    }
    if (!still) dance();
    drawLights();
  }

  function beatHit(bi, out) {
    if (out) {
      crew.h1.style.color = crew.h1.style.textShadow = crew.img.style.filter = '';
      return;
    }
    const c = DISCO[bi % DISCO.length];
    if (!still || !bi) {
      crew.h1.style.color = rgb(c);
      crew.h1.style.textShadow = `0 0 .3em ${rgb(c, 0.8)}`;
      crew.img.style.filter = `drop-shadow(0 0 1.1rem ${rgb(c, 0.9)})`;
    }
    if (!still && bi && bi % 4 === 0)
      for (const x of [0.06, 0.94])
        burst(
          W * x,
          H + 10,
          28,
          DISCO.map(d => rgb(d)),
          3,
        );
  }

  function dance() {
    const b = disco.beat,
      e = disco.env,
      q = Math.sin(Math.PI * b),
      p = (1 - (b % 1)) ** 3 * e;
    crew.main.style.scale = (1 + 0.03 * p).toFixed(4);
    crew.img.style.rotate = crew.ring.style.rotate = `${(q * 9 * e).toFixed(2)}deg`;
    crew.h1.style.rotate = `${(-q * 4 * e).toFixed(2)}deg`;
    crew.h1.style.translate = `0 ${(-Math.abs(q) * 8 * e).toFixed(1)}px`;
    crew.btns.forEach((el, i) => {
      const w = Math.sin(Math.PI * (b - i / 3));
      el.style.translate = `0 ${(-Math.abs(w) * 10 * e).toFixed(1)}px`;
      el.style.rotate = `${(w * 3 * e).toFixed(2)}deg`;
    });
  }

  function drawLights() {
    lc.globalCompositeOperation = 'source-over';
    lc.clearRect(0, 0, W, H);
    const e = disco.env;
    if (e < 0.002) return;
    const b = still ? 0 : disco.beat,
      s = still ? 0 : disco.t,
      bar = Math.floor(b / 4),
      p = still ? 0 : (1 - (b % 1)) ** 2;
    const cx = W / 2,
      cy = disco.by,
      L = Math.hypot(W, H) * 1.1;
    lc.globalCompositeOperation = 'lighter';
    const g = lc.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.85);
    g.addColorStop(0, rgb(DISCO[bar % DISCO.length], e * (0.2 + 0.08 * p)));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = g;
    lc.fillRect(0, 0, W, H);
    [
      [0.03, -0.02, 0.62, 0.8],
      [0.97, -0.02, 0.38, 0.8],
      [0.2, 1.02, 0.62, 0.15],
      [0.8, 1.02, 0.38, 0.15],
    ].forEach(([ox, oy, tx, ty], i) => {
      const x = ox * W,
        y = oy * H,
        a = Math.atan2(ty * H - y, tx * W - x) + Math.sin(s * (0.9 + i * 0.23) + i * 1.9) * 0.45,
        w = 0.075,
        c = DISCO[(i * 2 + bar) % DISCO.length];
      const bg = lc.createRadialGradient(x, y, 0, x, y, L);
      bg.addColorStop(0, rgb(c, e * (0.5 + 0.15 * p)));
      bg.addColorStop(1, rgb(c, 0));
      lc.fillStyle = bg;
      lc.beginPath();
      lc.moveTo(x, y);
      lc.lineTo(x + Math.cos(a - w) * L, y + Math.sin(a - w) * L);
      lc.lineTo(x + Math.cos(a + w) * L, y + Math.sin(a + w) * L);
      lc.closePath();
      lc.fill();
    });
    if (!speck) {
      speck = document.createElement('canvas');
      speck.width = speck.height = 32;
      const sg = speck.getContext('2d'),
        rg = sg.createRadialGradient(16, 16, 0, 16, 16, 16);
      rg.addColorStop(0, 'rgba(255,255,255,1)');
      rg.addColorStop(0.35, 'rgba(255,255,255,.55)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      sg.fillStyle = rg;
      sg.fillRect(0, 0, 32, 32);
    }
    const rot = still ? 0.4 : s * 0.7,
      RX = Math.max(W, H) * 0.8,
      RY = H * 0.85;
    for (const k of disco.specks) {
      const a = k.th + rot,
        d = Math.cos(a);
      if (d < 0.05) continue;
      const r = k.r * (0.55 + 0.45 * d);
      lc.globalAlpha =
        e * Math.min(1, d * 2.5) * (still ? 0.8 : 0.7 + 0.3 * Math.sin(s * 5 + k.th * 7));
      lc.drawImage(
        speck,
        cx + Math.sin(a) * Math.cos(k.ph) * RX - r * 2,
        cy + Math.sin(k.ph) * RY - r * 2,
        r * 4,
        r * 4,
      );
    }
    lc.globalAlpha = 1;
  }

  function drawFloor() {
    const e = disco.env,
      b = still ? 0 : disco.beat,
      bi = Math.floor(b),
      p = still ? 1 : (1 - (b - bi)) ** 2,
      pat = Math.floor(bi / 4) % 3;
    const vy = H * 0.6,
      yb = H * 1.06,
      cw = W < 600 ? W / 6 : Math.min(W / 9, 150),
      Z = [1, 1.4, 1.85, 2.4, 3],
      C = Math.ceil((1.5 * W) / cw) + 1;
    const X = (i, z) => W / 2 + (i * cw) / z,
      Y = z => vy + (yb - vy) / z,
      k = 0.88;
    for (let r = 0; r < Z.length - 1; r++) {
      const y0 = Y(Z[r]),
        y1 = Y(Z[r + 1]),
        my = (y0 + y1) / 2;
      for (let c = -C; c < C; c++) {
        const a = X(c, Z[r]),
          a2 = X(c + 1, Z[r]),
          f2 = X(c + 1, Z[r + 1]),
          f = X(c, Z[r + 1]);
        if (Math.max(f, f2) < 0 || Math.min(f, f2) > W) continue;
        const on =
          pat === 0
            ? hash(c, r, bi) < 0.4
            : pat === 1
              ? (c + r + bi) % 2 === 0
              : (((c - r + bi) % 4) + 4) % 4 === 0;
        const mx = (a + a2 + f + f2) / 4;
        ctx.beginPath();
        ctx.moveTo(mx + (a - mx) * k, my + (y0 - my) * k);
        ctx.lineTo(mx + (a2 - mx) * k, my + (y0 - my) * k);
        ctx.lineTo(mx + (f2 - mx) * k, my + (y1 - my) * k);
        ctx.lineTo(mx + (f - mx) * k, my + (y1 - my) * k);
        ctx.closePath();
        ctx.fillStyle = on
          ? rgb(DISCO[Math.floor(hash(c, r, bi + 50) * DISCO.length)], e * (0.6 + 0.4 * p))
          : `rgba(255,255,255,${(0.06 * e).toFixed(3)})`;
        ctx.fill();
      }
    }
  }

  function drawBall(cx, by, r) {
    const s = disco.t,
      bar = Math.floor(disco.beat / 4);
    let y = by;
    if (!still && s < 0.8) y = -r * 2 + (by + r * 2) * backOut(clamp(s / 0.8, 0, 1));
    else if (!still && s > DUR - 0.5) y = by - (by + r * 3) * ((s - DUR + 0.5) / 0.5) ** 2;
    ctx.save();
    if (still) ctx.globalAlpha = disco.env;
    ctx.strokeStyle = 'rgba(249,243,232,.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, y - r);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#3A3550';
    ctx.fill();
    ctx.save();
    ctx.clip();
    const rot = still ? 0.5 : s * 1.4,
      rows = 8,
      P = (la, lo) => [cx + r * Math.cos(la) * Math.sin(lo), y - r * Math.sin(la)];
    ctx.strokeStyle = 'rgba(20,12,30,.55)';
    ctx.lineWidth = 0.8;
    for (let i = 0; i < rows; i++) {
      const a0 = -Math.PI / 2 + (Math.PI * i) / rows,
        a1 = a0 + Math.PI / rows,
        am = (a0 + a1) / 2,
        n = Math.max(4, Math.round(18 * Math.cos(am))),
        hw = Math.PI / n;
      for (let j = 0; j < n; j++) {
        const m =
          ((((rot + (2 * j + 1) * hw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) -
          Math.PI;
        if (Math.abs(m) >= Math.PI / 2) continue;
        const o0 = Math.max(-Math.PI / 2, m - hw),
          o1 = Math.min(Math.PI / 2, m + hw),
          h = hash(i, j, 3);
        const lit = clamp(
            -0.45 * Math.cos(am) * Math.sin(m) +
              0.55 * Math.sin(am) +
              0.7 * Math.cos(am) * Math.cos(m),
            0,
            1,
          ),
          v = Math.round(70 + 150 * lit + 35 * h);
        ctx.fillStyle =
          lit > 0.9 && h > 0.5
            ? '#FFFFFF'
            : h > 0.86
              ? rgb(DISCO[(j + bar) % DISCO.length], 0.9)
              : `rgb(${v},${v},${Math.min(255, v + 18)})`;
        ctx.beginPath();
        ctx.moveTo(...P(a0, o0));
        ctx.lineTo(...P(a0, o1));
        ctx.lineTo(...P(a1, o1));
        ctx.lineTo(...P(a1, o0));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
    const sh = ctx.createRadialGradient(cx - r * 0.35, y - r * 0.35, r * 0.1, cx, y, r);
    sh.addColorStop(0, 'rgba(255,255,255,.25)');
    sh.addColorStop(0.6, 'rgba(255,255,255,0)');
    sh.addColorStop(1, 'rgba(10,5,20,.45)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.arc(cx, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = '#FFB43F';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - r * 0.2, y - r * 1.18, r * 0.4, r * 0.26, 3);
    ctx.fill();
    ctx.stroke();
    const gs = r * 0.32 * (still ? 1 : 0.6 + 0.4 * Math.sin(s * 9)),
      gx = cx - r * 0.45,
      gy = y - r * 0.5;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rr = i % 2 ? gs * 0.22 : gs,
        q = (i * Math.PI) / 4;
      ctx.lineTo(gx + Math.cos(q) * rr, gy + Math.sin(q) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function resize() {
    W = innerWidth;
    H = innerHeight;
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    plate.w = clamp(W * 0.3, 118, 170);
    plate.y = H - Math.max(70, H * 0.11);
    plate.x = clamp(plate.x || W / 2, plate.w / 2, W - plate.w / 2);
    if (sprites.length) ambFill();
    lights.width = W;
    lights.height = H;
    if (disco.on) fitDisco();
    if (mod && mod.resize) mod.resize();
  }

  function setLives(n) {
    const m = Math.max(3, n);
    while (livesEl.children.length < m) livesEl.append(document.createElement('i'));
    while (livesEl.children.length > m) livesEl.lastElementChild.remove();
    [...livesEl.children].forEach((el, i) => el.classList.toggle('lost', i >= n));
    livesEl.setAttribute('aria-label', `${n} liv tilbage`);
  }

  function setCombo() {
    comboEl.hidden = !G || G.streak < 10;
  }

  function start(id) {
    snd.init();
    if (mod) mod.stop();
    cur = id;
    mod = mods[id] || null;
    mode = 'play';
    paused = false;
    const game = (G = {
      id,
      t: 0,
      next: 0.7,
      score: 0,
      lives: 3,
      streak: 0,
      slow: 0,
      buns: [],
      token: null,
    });
    api({ action: 'start', game: id })
      .then(d => {
        game.token = d.token;
      })
      .catch(() => {});
    plate.x = W / 2;
    plate.bump = 0;
    plate.shake = 0;
    discoOff();
    root.classList.add('playing');
    over.hidden = true;
    pauseEl.hidden = true;
    hud.hidden = false;
    scoreEl.textContent = '0';
    statEl.hidden = true;
    statEl.classList.remove('warn');
    livesEl.hidden = id !== 'fang' && id !== 'brud';
    setLives(3);
    setCombo();
    hint.innerHTML = html(GAMES[id].hint);
    hint.style.top = id === 'slange' ? '27%' : id === 'brud' ? '60%' : '';
    hint.hidden = true;
    void hint.offsetWidth;
    hint.hidden = !GAMES[id].hint;
    if (mod) mod.start();
  }

  function back() {
    if (mod) mod.stop();
    mode = 'idle';
    G = null;
    mod = null;
    drag = null;
    paused = false;
    root.classList.remove('playing');
    hud.hidden = true;
    over.hidden = true;
    hint.hidden = true;
    pauseEl.hidden = true;
    stage.hidden = true;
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
    const meta = GAMES[cur],
      key = `bmo-${cur}-rekord`;
    const best = +store.get(key) || 0,
      rec = G.score > best;
    if (rec) store.set(key, G.score);
    leadEl.textContent = meta.lead;
    resEl.textContent = `${G.score} ${G.score === 1 ? meta.one : meta.many}`;
    bestEl.textContent =
      rec && G.score > 0 ? 'Ny rekord!' : `Din rekord: ${Math.max(best, G.score)}`;
    form.hidden = G.score < 1;
    saved.hidden = true;
    nameIn.value = store.get('bmo-navn') || '';
    lb.mine = null;
    lb.data = null;
    loadBoard();
    setTimeout(() => {
      if (mode !== 'over') return;
      over.hidden = false;
      over.querySelector('.card').scrollTop = 0;
      if (fine) (form.hidden ? $('.again') : nameIn).focus({ preventScroll: true });
    }, 650);
  }

  function lose() {
    G.lives--;
    G.streak = 0;
    setLives(G.lives);
    setCombo();
    snd.av();
    livesEl.classList.remove('hit');
    void livesEl.offsetWidth;
    livesEl.classList.add('hit');
    if (G.lives <= 0) gameOver();
  }

  function spawn() {
    const t = G.t,
      w = W < 600 ? 66 : 84;
    const pBurnt = t < 5 ? 0 : Math.min(0.3, 0.1 + t * 0.004);
    const pGold = t < 8 || G.buns.some(b => b.kind === 2 && b.st === 0) ? 0 : 0.045;
    const roll = Math.random(),
      kind = roll < pGold ? 2 : roll < pGold + pBurnt ? 1 : 0;
    const i = (Math.random() * sprites.length) | 0;
    G.buns.push({
      s: [sprites, burnt, golden][kind][i],
      kind,
      w,
      st: 0,
      t: 0,
      x: R(w * 0.6, W - w * 0.6),
      y: -w,
      vy: (200 + Math.min(t * 8, 340)) * (H / 800) * R(0.9, 1.15),
      vx: R(-30, 30),
      r: R(-0.4, 0.4),
      vr: R(-1.2, 1.2),
      f: Math.random() < 0.5 ? -1 : 1,
    });
    G.next = Math.max(0.36, 1.05 - t * 0.011) * R(0.8, 1.2);
  }

  function swat(b, px) {
    b.st = 2;
    b.vx = (b.x < px ? -1 : 1) * R(500, 700);
    b.vy = -R(350, 500);
    b.vr = R(-14, 14);
    burst(b.x, b.y, 12, ASH, 1.2);
    snd.swat();
  }

  function caught(b, top) {
    b.st = 1;
    b.t = 0;
    b.dx = b.x - plate.x;
    if (b.kind === 1) {
      plate.shake = 1;
      burst(plate.x, top, 16, ASH, 1.1);
      pop(plate.x, top - 40, 'Av!');
      lose();
      return;
    }
    const m = G.streak >= 10 ? 2 : 1,
      pts = (b.kind === 2 ? 5 : 1) * m;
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
    if (G.streak === 10) {
      pop(W / 2, H * 0.3, 'Combo ×2!');
      snd.combo();
    }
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
        b.y += b.vy * gdt;
        b.x += b.vx * gdt;
        b.r += b.vr * gdt;
        if (b.x < b.w / 2 || b.x > W - b.w / 2) b.vx *= -1;
        const bottom = b.y + b.w * AR * 0.44;
        if (
          mode === 'play' &&
          prev < top &&
          bottom >= top &&
          Math.abs(b.x - plate.x) < plate.w * 0.5 + b.w * 0.15
        )
          caught(b, top);
        else if (b.y - b.w > H) {
          b.st = 9;
          if (mode === 'play' && b.kind === 0) {
            pop(clamp(b.x, 40, W - 40), H - 40, 'Øv!');
            lose();
          }
        }
      } else if (b.st === 1) {
        b.t += dt;
        b.x = plate.x + b.dx;
        b.y = top - b.w * AR * 0.3;
        if (b.t > 0.3) b.st = 9;
      } else if (b.st === 2) {
        b.vy += 1400 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.r += b.vr * dt;
        if (b.y - b.w > H || b.x < -b.w || b.x > W + b.w) b.st = 9;
      }
    }
    G.buns = G.buns.filter(b => b.st !== 9);
  }

  function drawBun(b, s, a, dy = 0, dr = 0) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(b.x, b.y + dy);
    ctx.rotate(b.r + dr);
    ctx.scale(b.f * s, s);
    ctx.drawImage(b.s, -b.w / 2, (-b.w * AR) / 2, b.w, b.w * AR);
    ctx.restore();
  }

  function smoke(b) {
    ctx.save();
    ctx.strokeStyle = 'rgba(107,90,76,.55)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (const k of [-1, 1]) {
      const x0 = b.x + k * b.w * 0.14,
        y0 = b.y - b.w * AR * 0.42;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      for (let j = 1; j <= 6; j++) ctx.lineTo(x0 + Math.sin(now * 0.006 + j + k) * 3, y0 - j * 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  function sparkle(b) {
    ctx.save();
    ctx.fillStyle = '#FFE680';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 3; k++) {
      const a = now * 0.003 + k * 2.1,
        x = b.x + Math.cos(a) * b.w * 0.62,
        y = b.y + Math.sin(a) * b.w * 0.42,
        s = 5 + Math.sin(now * 0.01 + k) * 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rr = i % 2 ? s * 0.35 : s,
          q = (i * Math.PI) / 4;
        ctx.lineTo(x + Math.cos(q) * rr, y + Math.sin(q) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlate() {
    const w = plate.w,
      h = w * 0.2,
      s = 1 + plate.bump * 0.06;
    ctx.save();
    ctx.translate(plate.x + Math.sin(now * 0.06) * 6 * plate.shake, plate.y);
    ctx.scale(s, 1 / s);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = INK;
    const el = (y, rx, ry, fill, stroke) => {
      ctx.beginPath();
      ctx.ellipse(0, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) ctx.stroke();
    };
    el(h * 0.2, w / 2, h / 2, '#E3D6BD', true);
    el(0, w / 2, h / 2, '#FFF9EE', true);
    el(0, w * 0.32, h * 0.28, '#EFE5D2', false);
    ctx.restore();
  }

  function frame(t) {
    now = t;
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    if (spaceFull || root.classList.contains('kort')) {
      requestAnimationFrame(frame);
      return;
    }
    ambA += ((mode === 'idle' ? 1 : 0) - ambA) * Math.min(1, dt * 6);
    for (const b of amb) {
      b.pop = Math.max(0, b.pop - dt * 5);
      if (b.die) {
        b.die += dt;
        if (b.die > 0.25) ambSpawn(b, true);
        continue;
      }
      b.y += b.vy * dt;
      b.r += b.vr * dt;
      if (!still) b.x += Math.sin((t / 1000) * 0.6 + b.ph) * 8 * dt;
      if (b.y - b.w > H) ambSpawn(b, true);
    }
    if (disco.on) discoTick(t);
    if (G && !mod && !paused) updateGame(dt);
    if (mod && !paused) mod.update(dt);
    for (const c of crumbs) {
      c.t += dt;
      c.vy += 900 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.r += c.vr * dt;
    }
    for (let i = crumbs.length - 1; i >= 0; i--) if (crumbs[i].t > crumbs[i].l) crumbs.splice(i, 1);
    for (const p of pops) p.t += dt;
    for (let i = pops.length - 1; i >= 0; i--) if (pops[i].t > 0.8) pops.splice(i, 1);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (disco.on && disco.env > 0.002) {
      drawFloor();
      for (const [x, y, r] of disco.balls) drawBall(x, y, r);
    }
    const hop = disco.on && !still ? disco.env : 0;
    if (ambA > 0.01)
      for (const b of amb) {
        const k = b.die ? 1 - b.die / 0.25 : 1,
          q = hop * Math.sin(Math.PI * disco.beat) * b.f;
        drawBun(
          b,
          (1 - 0.1 * b.pop) * (0.6 + 0.4 * k),
          ambA * k,
          -Math.abs(q) * b.w * 0.15,
          q * 0.35,
        );
      }
    if (G && !mod) {
      if (G.slow > 0) {
        const g = ctx.createRadialGradient(
          W / 2,
          H / 2,
          Math.min(W, H) * 0.3,
          W / 2,
          H / 2,
          Math.max(W, H) * 0.75,
        );
        g.addColorStop(0, 'rgba(255,196,40,0)');
        g.addColorStop(1, `rgba(255,196,40,${(Math.min(1, G.slow) * 0.35).toFixed(3)})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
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
      ctx.translate(c.x, c.y);
      ctx.rotate(c.r);
      ctx.fillStyle = c.c;
      ctx.fillRect(-c.s / 2, -c.s / 2, c.s, c.s * 0.8);
      ctx.restore();
    }
    ctx.font = `400 ${W < 600 ? 30 : 36}px "Caveat Brush", cursive`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (const p of pops) {
      const y = p.y - p.t * 50;
      ctx.globalAlpha = 1 - p.t / 0.8;
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#F9F3E8';
      ctx.strokeText(p.txt, p.x, y);
      ctx.fillStyle = p.col;
      ctx.fillText(p.txt, p.x, y);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  async function api(body) {
    const r = await fetch(
      body ? API : `${API}?g=${cur}`,
      body
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : { cache: 'no-store' },
    );
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = new Error(d.error || 'fejl');
      e.code = d.error;
      throw e;
    }
    return d;
  }

  function renderBoard() {
    tabs.forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === lb.tab)));
    const rows = lb.data && lb.data[lb.tab];
    list.replaceChildren();
    if (!rows || !rows.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = rows
        ? 'Ingen på listen endnu. Bliv den første.'
        : lb.err
          ? 'Listen kunne ikke hentes.'
          : 'Henter listen...';
      list.append(li);
      return;
    }
    rows.forEach((e, i) => {
      const li = document.createElement('li');
      if (lb.mine && e.n === lb.mine.n && e.s === lb.mine.s) li.className = 'me';
      for (const [cls, txt] of [
        ['rk', `${i + 1}.`],
        ['nn', e.n],
        ['ss', String(e.s)],
      ]) {
        const s = document.createElement('span');
        s.className = cls;
        s.textContent = txt;
        li.append(s);
      }
      list.append(li);
    });
  }

  function loadBoard() {
    lb.err = false;
    renderBoard();
    api()
      .then(d => {
        if (!lb.mine) {
          lb.data = d;
          renderBoard();
        }
      })
      .catch(() => {
        lb.err = true;
        renderBoard();
      });
  }

  const cleanName = v =>
    v
      .toUpperCase()
      .replace(/[^A-ZÆØÅ]/g, '')
      .slice(0, 3);
  const say = t => {
    saved.textContent = t;
    saved.hidden = false;
  };

  nameIn.addEventListener('input', () => {
    const v = cleanName(nameIn.value);
    if (v !== nameIn.value) nameIn.value = v;
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const n = cleanName(nameIn.value);
    if (n.length !== 3) {
      say('Skriv tre bogstaver.');
      nameIn.focus();
      return;
    }
    if (!G || !G.token) {
      say('Scoren kunne ikke gemmes. Prøv igen.');
      return;
    }
    const game = G;
    saveBtn.disabled = true;
    api({ action: 'submit', game: game.id, token: game.token, name: n, score: game.score })
      .then(d => {
        store.set('bmo-navn', n);
        game.token = null;
        lb.mine = { n, s: game.score };
        lb.data = d;
        lb.tab = 'day';
        form.hidden = true;
        say(d.rank ? `Gemt. Du er nr. ${d.rank} i dag.` : 'Gemt.');
        renderBoard();
      })
      .catch(err => {
        say(
          {
            name: 'De bogstaver går ikke. Prøv nogle andre.',
            rate: 'Rolig nu. Prøv igen om lidt.',
            score: 'Den score tror serveren ikke på.',
            token: 'Spillet er for gammelt til listen. Spil igen.',
          }[err.code] || 'Scoren kunne ikke gemmes. Prøv igen.',
        );
      })
      .finally(() => {
        saveBtn.disabled = false;
      });
  });
  tabs.forEach(b =>
    b.addEventListener('click', () => {
      lb.tab = b.dataset.tab;
      renderBoard();
    }),
  );

  const setSnd = () => {
    sndBtn.classList.toggle('off', !snd.on);
    sndBtn.setAttribute('aria-pressed', String(snd.on));
  };
  sndBtn.addEventListener('click', () => {
    snd.toggle();
    setSnd();
    if (snd.on) snd.plop();
  });
  setSnd();

  addEventListener('pointerdown', e => {
    snd.init();
    if (e.target.closest('a, button, input, .over, .pause, .plist, .logo, .space, .privat')) return;
    const x = e.clientX,
      y = e.clientY;
    if (mode === 'idle') {
      for (let i = amb.length - 1; i >= 0; i--)
        if (!amb[i].die && hit(amb[i], x, y, 1.1)) return bite(amb[i], x, y);
      return;
    }
    if (mode !== 'play' || paused) return;
    if (mod) {
      if (mod.down) mod.down(e);
      return;
    }
    const k = e.pointerType === 'mouse' ? 1.15 : 1.5;
    for (let i = G.buns.length - 1; i >= 0; i--) {
      const b = G.buns[i];
      if (b.kind === 1 && b.st === 0 && hit(b, x, y, k)) return swat(b, x);
    }
    if (e.pointerType !== 'mouse') drag = { id: e.pointerId, x };
  });

  addEventListener('pointermove', e => {
    const x = e.clientX,
      y = e.clientY;
    if (mode === 'play' && !paused) {
      if (mod) {
        if (mod.move) mod.move(e);
      } else if (e.pointerType === 'mouse') plate.x = x;
      else if (drag && drag.id === e.pointerId) {
        plate.x += (x - drag.x) * 1.3;
        drag.x = x;
      }
    }
    if (e.pointerType !== 'mouse') return;
    const hot =
      mode === 'idle'
        ? amb.some(b => !b.die && hit(b, x, y, 1.1))
        : mode === 'play' &&
          !mod &&
          G.buns.some(b => b.kind === 1 && b.st === 0 && hit(b, x, y, 1.15));
    root.style.cursor = hot ? 'pointer' : '';
  });

  const endDrag = e => {
    if (drag && drag.id === e.pointerId) drag = null;
    if (mod && mod.up) mod.up(e);
  };
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);

  addEventListener('keydown', e => {
    snd.init();
    if (spaceOn) {
      snd.init().then(breathe);
      return;
    }
    if (mode === 'idle') {
      if (e.key === 'Escape' && privOn) {
        privClose(privKb);
        return;
      }
      if (e.key === 'Escape' && inl) {
        kbd = true;
        tab(null);
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        typed = (typed + e.key.toLowerCase()).slice(-3);
        if (typed === 'bmo') {
          typed = '';
          startDisco();
        }
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      return mode === 'play' ? pause(!paused) : back();
    }
    if (mode !== 'play') return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'p') return pause(!paused);
    if (paused) return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's', ' '].includes(k)) {
      keys[k] = true;
      e.preventDefault();
    }
    if (mod && mod.key && !e.repeat) mod.key(k);
  });
  addEventListener('keyup', e => {
    delete keys[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  });
  addEventListener('blur', () => {
    for (const k in keys) delete keys[k];
  });
  addEventListener('resize', resize);

  logo.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || still) return;
    const r = logo.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width - 0.5,
      y = (e.clientY - r.top) / r.height - 0.5;
    logo.style.setProperty('--ry', `${x * 22}deg`);
    logo.style.setProperty('--rx', `${-y * 22}deg`);
  });
  const spin = { a: 0, t0: 0, raf: 0 };
  const spinStep = now => {
    const k = Math.min(Math.max((now - spin.t0) / 3400, 0), 1),
      e = k < 0.25 ? (k * k) / 0.25 : 1 - (1 - k) ** 2 / 0.75;
    crew.ring.style.setProperty('--spin', `${((spin.a + 120 * e) % 360).toFixed(2)}deg`);
    if (k < 1) spin.raf = requestAnimationFrame(spinStep);
    else {
      spin.a = (spin.a + 120) % 360;
      spin.raf = 0;
    }
  };
  logo.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse' && !still && !spin.raf) {
      spin.t0 = performance.now();
      spin.raf = requestAnimationFrame(spinStep);
    }
  });
  logo.addEventListener('pointerleave', () => {
    logo.style.removeProperty('--rx');
    logo.style.removeProperty('--ry');
  });
  const logoCrumbs = (x0, y0, n, spread) => {
    for (let i = 0; i < n; i++) {
      const c = document.createElement('i');
      c.className = 'crumb';
      c.style.background = pick(BREAD);
      c.style.left = `${x0}px`;
      c.style.top = `${y0}px`;
      logo.append(c);
      const a = R(-Math.PI * 0.95, -Math.PI * 0.05),
        v = R(50, 120) * spread,
        dx = Math.cos(a) * v,
        dy = Math.sin(a) * v;
      c.animate(
        [
          { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
          {
            transform: `translate(${dx}px,${dy}px) rotate(${R(-360, 360)}deg)`,
            opacity: 1,
            offset: 0.45,
          },
          {
            transform: `translate(${dx * 1.4}px,${dy + 140}px) rotate(${R(-720, 720)}deg)`,
            opacity: 0,
          },
        ],
        { duration: R(700, 1000), easing: 'cubic-bezier(.2,.6,.4,1)' },
      ).onfinish = () => c.remove();
    }
  };
  const squish = () => {
    logo.classList.remove('squish');
    void logo.offsetWidth;
    logo.classList.add('squish');
  };

  const boomBox = $('.boom');
  function explode(c) {
    const l = logo.getBoundingClientRect(),
      cx = l.left + l.width / 2,
      cy = l.top + l.height / 2;
    const n = Math.round(6 + 34 * c),
      gr = 1600,
      dur = 1.6,
      steps = 16;
    for (let i = 0; i < n; i++) {
      const img = document.createElement('img'),
        w = R(40, 90);
      img.src = `assets/bun-${1 + ((Math.random() * 6) | 0)}.svg`;
      img.alt = '';
      img.style.cssText = `left:${cx}px;top:${cy}px;width:${w}px;margin:${(-w * AR) / 2}px 0 0 ${-w / 2}px`;
      boomBox.append(img);
      const a = R(-Math.PI, 0) + R(-0.4, 0.4),
        v = R(400, 700 + 600 * c),
        vx = Math.cos(a) * v,
        vy = Math.sin(a) * v - 150,
        vr = R(-720, 720),
        f = Math.random() < 0.5 ? -1 : 1;
      const frames = [];
      for (let k = 0; k <= steps; k++) {
        const t = (dur * k) / steps;
        frames.push({
          transform: `translate(${vx * t}px,${vy * t + 0.5 * gr * t * t}px) rotate(${vr * t}deg) scale(${f * (0.4 + Math.min(1, k / 3) * 0.6)},${0.4 + Math.min(1, k / 3) * 0.6})`,
        });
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
      if (!charge.on) {
        charge.on = true;
        logo.classList.add('charging');
        charge.stop = snd.charge();
      }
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
    if (charge.stop) {
      charge.stop();
      charge.stop = null;
    }
    for (const k of ['--s', '--c', '--tx', '--ty']) logo.style.removeProperty(k);
    logo.classList.remove('charging');
    if (charge.on) {
      charge.skipClick = true;
      if (fire) explode(charge.c);
    }
    charge.on = false;
    charge.c = 0;
  };
  logo.addEventListener('pointerdown', e => {
    if (still || charge.id !== null) return;
    charge.id = e.pointerId;
    charge.t0 = performance.now();
    charge.skipClick = false;
    try {
      logo.setPointerCapture(e.pointerId);
    } catch (err) {}
    charge.raf = requestAnimationFrame(chargeTick);
  });
  logo.addEventListener('pointerup', e => {
    if (e.pointerId === charge.id) chargeEnd(true);
  });
  logo.addEventListener('pointercancel', e => {
    if (e.pointerId === charge.id) chargeEnd(false);
  });
  logo.addEventListener('contextmenu', e => e.preventDefault());

  logo.addEventListener('click', e => {
    if (charge.skipClick) {
      charge.skipClick = false;
      return;
    }
    const tnow = performance.now();
    taps = tnow - tapT > 1200 ? 1 : taps + 1;
    tapT = tnow;
    if (taps >= 10) {
      taps = 0;
      startDisco();
    }
    snd.plop(0.3);
    if (still) return;
    squish();
    const r = logo.getBoundingClientRect();
    logoCrumbs(e.clientX - r.left, e.clientY - r.top, 14, 1);
  });

  const title0 = document.title,
    icon = document.querySelector('link[rel="icon"]'),
    icon0 = icon ? icon.href : '';
  let sadIcon = '',
    welcomeT = 0;
  const makeSad = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.drawImage(sprites[0], 0, 12, 64, 64 * AR);
    g.fillStyle = INK;
    g.strokeStyle = INK;
    g.lineWidth = 3;
    g.lineCap = 'round';
    for (const x of [24, 40]) {
      g.beginPath();
      g.arc(x, 22, 3.2, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    g.moveTo(18, 17);
    g.lineTo(26, 14);
    g.moveTo(46, 17);
    g.lineTo(38, 14);
    g.stroke();
    g.beginPath();
    g.arc(32, 33, 6, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
    g.fillStyle = '#5BB8E8';
    g.beginPath();
    g.moveTo(21, 25);
    g.quadraticCurveTo(16, 32, 21, 35);
    g.quadraticCurveTo(26, 32, 21, 25);
    g.fill();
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
      welcomeT = setTimeout(() => {
        document.title = root.classList.contains('kort') ? 'Bollekortet' : title0;
      }, 2500);
    }
  });

  const wide = matchMedia('(min-width: 64rem) and (hover: hover) and (pointer: fine)');
  let inl = null,
    kbd = false,
    tabT = 0,
    phaseT = 0,
    flyA = [];
  const fly = out => {
    flyA.forEach(a => a.cancel());
    flyA = [];
    crew.h1.style.visibility = out && still ? 'hidden' : '';
    if (still) return;
    const fs = parseFloat(getComputedStyle(crew.h1).fontSize),
      mid = (letters.length - 1) / 2;
    flyA = letters.map((c, i) => {
      const r = Math.random() * 30 - 15,
        d = Math.abs(i - mid);
      return c.animate(
        out
          ? [
              {
                transform: 'none',
                opacity: 1,
                filter: 'blur(0px)',
                easing: 'cubic-bezier(.3,0,.6,1)',
              },
              {
                transform: `translateY(${fs * 0.05}px) scale(1.06,.9)`,
                opacity: 1,
                filter: 'blur(0px)',
                offset: 0.22,
                easing: 'cubic-bezier(.5,0,.85,.3)',
              },
              {
                transform: `translateY(${-fs * 0.9}px) rotate(${r}deg) scale(.8)`,
                opacity: 0,
                filter: 'blur(8px)',
              },
            ]
          : [
              {
                transform: `translateY(${-fs * 0.7}px) rotate(${r}deg) scale(.85)`,
                opacity: 0,
                filter: 'blur(8px)',
                easing: 'cubic-bezier(.4,0,.9,.6)',
              },
              {
                transform: 'translateY(0px) scale(1.12,.86)',
                opacity: 1,
                filter: 'blur(0px)',
                offset: 0.5,
                easing: 'cubic-bezier(.3,.7,.4,1)',
              },
              {
                transform: `translateY(${-fs * 0.05}px) scale(.97,1.03)`,
                opacity: 1,
                filter: 'blur(0px)',
                offset: 0.75,
              },
              { transform: 'none', opacity: 1, filter: 'blur(0px)' },
            ],
        {
          duration: out ? 560 : 820,
          delay: out ? d * 24 : 480 + d * 40,
          fill: out ? 'forwards' : 'backwards',
        },
      );
    });
    if (out)
      Promise.all(flyA.map(a => a.finished))
        .then(() => {
          if (inl) crew.h1.style.visibility = 'hidden';
        })
        .catch(() => {});
  };
  const tab = dlg => {
    if (dlg === inl) return;
    const was = inl;
    if (was && was.contains(document.activeElement))
      (was === shelf ? songBtn : playBtn).focus({ preventScroll: true });
    inl = dlg;
    playBtn.setAttribute('aria-expanded', String(dlg === arcade));
    songBtn.setAttribute('aria-expanded', String(dlg === shelf));
    clearTimeout(tabT);
    if (was) was.classList.add('out');
    if (dlg) {
      dlg.classList.remove('out');
      dlg.show();
      if (!kbd && dlg.contains(document.activeElement)) document.activeElement.blur();
    }
    if (!was !== !dlg) {
      clearTimeout(phaseT);
      root.classList.remove('tab-in', 'tab-out');
      root.classList.add(dlg ? 'tab-in' : 'tab-out');
      root.classList.toggle('tabbed', !!dlg);
      fly(!!dlg);
      phaseT = setTimeout(() => root.classList.remove('tab-in', 'tab-out'), 1700);
    }
    const shut = () => {
      for (const d of [shelf, arcade])
        if (d !== inl) {
          if (d.open) d.close();
          d.classList.remove('out');
        }
    };
    if (still) shut();
    else tabT = setTimeout(shut, 580);
  };
  wide.addEventListener('change', () => {
    if (inl && !wide.matches) tab(null);
  });
  const aim = (dlg, btn) => {
    const r = btn ? btn.getBoundingClientRect() : null,
      ok = r && r.width;
    dlg.style.setProperty(
      '--fx',
      `${ok ? Math.round(r.left + r.width / 2 - innerWidth / 2) : 0}px`,
    );
    dlg.style.setProperty(
      '--fy',
      `${ok ? Math.round(r.top + r.height / 2 - innerHeight / 2) : 40}px`,
    );
  };
  const openDlg = (dlg, btn) => {
    if (wide.matches) return tab(dlg);
    if (dlg.open) return;
    dlg.classList.remove('closing', 'going');
    aim(dlg, btn);
    dlg.showModal();
    if (!kbd && dlg.contains(document.activeElement)) document.activeElement.blur();
  };
  const shutDlg = (dlg, btn, go) => {
    if (dlg === inl) {
      if (!go) tab(null);
      return;
    }
    if (!dlg.open || dlg.classList.contains('closing') || dlg.classList.contains('going')) return;
    if (still) {
      dlg.close();
      return;
    }
    aim(dlg, btn);
    dlg.classList.add(go ? 'going' : 'closing');
    setTimeout(
      () => {
        dlg.classList.remove('closing', 'going');
        dlg.close();
      },
      go ? 470 : 570,
    );
  };
  const songBtn = $('.song'),
    shelf = $('#sange'),
    tracks = [...shelf.querySelectorAll('.track')],
    tune = new Audio();
  const seekEl = document.createElement('div'),
    times = document.createElement('div');
  seekEl.className = 'seek';
  seekEl.tabIndex = 0;
  seekEl.setAttribute('role', 'slider');
  seekEl.setAttribute('aria-label', 'Spol i sangen');
  seekEl.setAttribute('aria-valuemin', '0');
  seekEl.append(document.createElement('i'));
  times.className = 'times';
  times.setAttribute('aria-hidden', 'true');
  times.append(document.createElement('span'), document.createElement('span'));
  let track = null,
    scrub = null;
  const sheet = matchMedia('(max-width: 40rem), (max-height: 30rem) and (pointer: coarse)');
  const bar = shelf.querySelector('.spiller'),
    nu = bar.querySelector('.nu'),
    pp = bar.querySelector('.pp');
  const inBar = () => sheet.matches && !wide.matches;
  const place = () => {
    if (track) (inBar() ? bar : track.parentElement).append(seekEl, times);
  };
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const showT = () => {
    const d = tune.duration || 0,
      c = Math.min(d, scrub ? scrub.t : tune.currentTime || 0);
    seekEl.style.setProperty('--t', d ? c / d : 0);
    times.firstChild.textContent = fmt(c);
    times.lastChild.textContent = d ? `−${fmt(d - c)}` : '';
    seekEl.setAttribute('aria-valuemax', String(Math.round(d)));
    seekEl.setAttribute('aria-valuenow', String(Math.round(c)));
    seekEl.setAttribute('aria-valuetext', `${fmt(c)} af ${fmt(d)}`);
  };
  const seekAt = e => {
    const r = seekEl.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width, 0, 1) * tune.duration;
  };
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
    try {
      seekEl.setPointerCapture(e.pointerId);
    } catch (err) {}
    scrub = { id: e.pointerId, t: seekAt(e) };
    seekEl.classList.add('drag');
    showT();
  });
  seekEl.addEventListener('pointermove', e => {
    if (scrub && scrub.id === e.pointerId) {
      scrub.t = seekAt(e);
      showT();
    }
  });
  seekEl.addEventListener('pointerup', e => unscrub(e, true));
  seekEl.addEventListener('pointercancel', e => unscrub(e, false));
  seekEl.addEventListener('keydown', e => {
    const step = {
      ArrowLeft: -5,
      ArrowDown: -5,
      ArrowRight: 5,
      ArrowUp: 5,
      PageDown: -15,
      PageUp: 15,
    }[e.key];
    if (!tune.duration || (step === undefined && e.key !== 'Home' && e.key !== 'End')) return;
    e.preventDefault();
    tune.currentTime =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? tune.duration - 0.5
          : clamp(tune.currentTime + step, 0, tune.duration - 0.25);
    showT();
  });
  const mark = () => {
    songBtn.classList.toggle('on', !tune.paused);
    pp.setAttribute('aria-pressed', String(!tune.paused));
    tracks.forEach(t => t.setAttribute('aria-pressed', String(t === track && !tune.paused)));
  };
  const glide = (els, fn) => {
    const was = still ? [] : els.map(el => el.getBoundingClientRect());
    fn();
    if (still) return;
    els.forEach((el, i) => {
      const a = was[i],
        b = el.getBoundingClientRect(),
        dx = a.left - b.left,
        dy = a.top - b.top;
      if (!b.width) return;
      if (!a.width)
        return void el.animate(
          { opacity: [0, 1], translate: ['0 .4rem', '0 0'] },
          { duration: 450, delay: 250, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' },
        );
      if (Math.abs(dx) + Math.abs(dy) > 0.5)
        el.animate(
          { translate: [`${dx}px ${dy}px`, '0px 0px'] },
          { duration: 750, easing: 'cubic-bezier(.22,1,.36,1)' },
        );
    });
  };
  const cue = t => {
    if (t === track && !tune.paused) return tune.pause();
    if (t !== track) {
      const li = t.parentElement,
        cards = !shelf.matches(':modal');
      track = t;
      tune.src = t.dataset.src;
      nu.textContent = t.querySelector('b').textContent;
      if (inBar()) {
        const y0 = shelf.getBoundingClientRect().top;
        shelf.classList.add('med-sang');
        for (const c of shelf.querySelectorAll('li.cur')) c.classList.remove('cur');
        li.classList.add('cur');
        place();
        showT();
        const dy = y0 - shelf.getBoundingClientRect().top;
        if (!still && shelf.open) {
          if (dy > 0.5)
            shelf.animate(
              { translate: [`0 ${dy}px`, '0 0'] },
              { duration: 500, easing: 'cubic-bezier(.32,.72,0,1)' },
            );
          nu.animate(
            { opacity: [0, 1], translate: ['.6rem 0', '0 0'] },
            { duration: 450, easing: 'cubic-bezier(.22,1,.36,1)' },
          );
        }
      } else
        glide([...shelf.querySelectorAll(cards ? '.track > *' : 'li')], () => {
          shelf.classList.add('med-sang');
          for (const c of shelf.querySelectorAll('li.cur')) c.classList.remove('cur');
          li.classList.add('cur');
          place();
          showT();
        });
      if (!still && !inBar()) {
        if (cards)
          li.animate([{ scale: '1' }, { scale: '1.05', offset: 0.3 }, { scale: '1' }], {
            duration: 700,
            easing: 'cubic-bezier(.3,0,.2,1)',
          });
        t.querySelector('i').animate(
          [
            { scale: '1' },
            { scale: '.82', offset: 0.25 },
            { scale: '1.12', offset: 0.6 },
            { scale: '1' },
          ],
          { duration: 550, easing: 'ease-out' },
        );
        seekEl.animate(
          {
            opacity: [0, 1],
            clipPath: ['inset(-12px 100% -12px -12px)', 'inset(-12px -12px -12px -12px)'],
          },
          { duration: 750, delay: 180, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'backwards' },
        );
        times.animate(
          { opacity: [0, 1], translate: ['0 .5rem', '0 0'] },
          { duration: 500, delay: 450, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' },
        );
      }
    }
    tune.play().catch(mark);
  };
  tracks.forEach(t => t.addEventListener('click', () => cue(t)));
  pp.addEventListener('click', () => cue(track || tracks[0]));
  bar
    .querySelector('.naeste')
    .addEventListener('click', () => cue(tracks[(tracks.indexOf(track) + 1) % tracks.length]));
  bar.querySelector('.forr').addEventListener('click', () => {
    const i = tracks.indexOf(track);
    if (tune.currentTime > 3 || i < 1) {
      tune.currentTime = 0;
      showT();
    } else cue(tracks[i - 1]);
  });
  sheet.addEventListener('change', place);
  wide.addEventListener('change', place);
  tune.addEventListener('play', mark);
  tune.addEventListener('play', hush);
  tune.addEventListener('pause', mark);
  tune.addEventListener('timeupdate', showT);
  tune.addEventListener('durationchange', showT);
  tune.addEventListener('ended', () => {
    const next = tracks[tracks.indexOf(track) + 1];
    if (next) cue(next);
  });
  let piratPause = false;
  document.addEventListener('pirat', e => {
    if (e.detail) {
      piratPause = !tune.paused;
      tune.pause();
    } else if (piratPause) {
      piratPause = false;
      tune.play().catch(mark);
    }
  });
  songBtn.addEventListener('click', e =>
    ((kbd = !e.detail), inl === shelf) ? tab(null) : openDlg(shelf, songBtn),
  );
  shelf.addEventListener('click', e => {
    if (e.target === shelf || e.target.closest('.shut')) shutDlg(shelf, songBtn);
  });
  shelf.addEventListener('cancel', e => {
    e.preventDefault();
    shutDlg(shelf, songBtn);
  });

  const kit = {
    html,
    ctx,
    snd,
    stage,
    keys,
    still,
    fine,
    store,
    sprites,
    burnt,
    golden,
    AR,
    INK,
    BREAD,
    ASH,
    GOLD,
    R,
    pick,
    clamp,
    burst,
    pop,
    drawBun,
    get W() {
      return W;
    },
    get H() {
      return H;
    },
    get now() {
      return now;
    },
    get top() {
      return hud.getBoundingClientRect().bottom;
    },
    score(n) {
      if (G) {
        G.score = n;
        scoreEl.textContent = n;
      }
    },
    lives(n) {
      setLives(n);
    },
    hit() {
      livesEl.classList.remove('hit');
      void livesEl.offsetWidth;
      livesEl.classList.add('hit');
    },
    stat(t, warn) {
      statEl.hidden = !t;
      statEl.textContent = t || '';
      statEl.classList.toggle('warn', !!warn);
    },
    end() {
      gameOver();
    },
  };
  window.bmoSpil = {};
  const need = id =>
    id === 'fang' || mods[id]
      ? Promise.resolve()
      : new Promise((ok, no) => {
          const el = document.createElement('script');
          const u = `assets/spil/${id}.js?v=${V}`;
          el.src = tt ? tt.createScriptURL(u) : u;
          el.onload = () => {
            const f = window.bmoSpil[id];
            if (f) {
              mods[id] = f(kit);
              ok();
            } else no();
          };
          el.onerror = no;
          document.head.append(el);
        });
  const arcade = $('#spil'),
    gameRows = [...arcade.querySelectorAll('.gm')];
  function openArcade(id) {
    for (const b of gameRows) {
      const best = +store.get(`bmo-${b.dataset.spil}-rekord`) || 0;
      b.querySelector('span').textContent = best ? `Rekord ${best}` : '';
    }
    openDlg(arcade, playBtn);
    const row = gameRows.find(b => b.dataset.spil === id);
    if (row) row.focus({ preventScroll: true });
  }
  for (const d of [shelf, arcade])
    d.querySelectorAll('li').forEach((el, i) => el.style.setProperty('--n', i));
  arcade.addEventListener('click', e => {
    if (e.target === arcade || e.target.closest('.shut')) shutDlg(arcade, playBtn);
  });
  arcade.addEventListener('cancel', e => {
    e.preventDefault();
    shutDlg(arcade, playBtn);
  });
  gameRows.forEach(b =>
    b.addEventListener('click', () => {
      if (b.disabled) return;
      b.disabled = true;
      need(b.dataset.spil)
        .then(() => {
          shutDlg(arcade, playBtn, true);
          start(b.dataset.spil);
        })
        .catch(() => {})
        .finally(() => {
          b.disabled = false;
        });
    }),
  );

  playBtn.addEventListener('click', e =>
    ((kbd = !e.detail), inl === arcade) ? tab(null) : openArcade(),
  );

  const polBtn = $('.pol'),
    privEl = $('#privat'),
    privH = $('#privat-h');
  let privOn = false,
    privKb = false,
    privT = 0;
  const privFit = () => {
    const L = logo.offsetHeight,
      k = 0.3889,
      m = crew.main.getBoundingClientRect().top + scrollY,
      pad = parseFloat(getComputedStyle(document.body).paddingTop) || 0;
    logo.style.setProperty('--k', String(k));
    logo.style.setProperty(
      '--up',
      `${Math.max(0, m + logo.offsetTop + (L * (1 - k)) / 2 - pad)}px`,
    );
    privEl.style.setProperty('--pt', `${pad - m + L * k + 24}px`);
  };
  const privOpen = () => {
    if (privOn) return;
    privOn = true;
    clearTimeout(privT);
    const was = inl;
    if (was) {
      inl = null;
      playBtn.setAttribute('aria-expanded', 'false');
      songBtn.setAttribute('aria-expanded', 'false');
      was.classList.add('out');
      clearTimeout(tabT);
      tabT = setTimeout(
        () => {
          for (const d of [shelf, arcade]) {
            if (d.open) d.close();
            d.classList.remove('out');
          }
        },
        still ? 0 : 580,
      );
    }
    polBtn.setAttribute('aria-expanded', 'true');
    if (scrollY) scrollTo(0, 0);
    privFit();
    privEl.classList.remove('out');
    privEl.classList.toggle('in', !still);
    privEl.hidden = false;
    clearTimeout(phaseT);
    root.classList.remove('tab-out', 'tabbed', 'privat-ud');
    root.classList.add('tab-in', 'privat-ind');
    if (!was) fly(true);
    privH.focus({ preventScroll: true });
    privT = setTimeout(
      () => {
        root.classList.remove('tab-in');
        crew.h1.style.visibility = 'hidden';
      },
      still ? 0 : 1700,
    );
  };
  const privClose = kb => {
    if (!privOn) return;
    privOn = false;
    clearTimeout(privT);
    polBtn.setAttribute('aria-expanded', 'false');
    const done = () => {
      const y = scrollY;
      privEl.hidden = true;
      privEl.classList.remove('in', 'out');
      scrollTo(0, 0);
      if (y && !still)
        crew.main.animate(
          [{ translate: `0 ${-Math.min(y, innerHeight * 0.6)}px` }, { translate: '0 0' }],
          { duration: 750, easing: 'cubic-bezier(.2,.75,.3,1)' },
        );
      logo.style.removeProperty('--k');
      logo.style.removeProperty('--up');
      root.classList.remove('privat-ind', 'tab-in');
      root.classList.add('privat-ud', 'tab-out');
      fly(false);
      if (kb) polBtn.focus({ preventScroll: true });
      privT = setTimeout(() => root.classList.remove('privat-ud', 'tab-out'), still ? 0 : 1800);
    };
    if (still) return done();
    privEl.classList.add('out');
    privT = setTimeout(done, 300);
  };
  polBtn.addEventListener('click', e => {
    privKb = !e.detail;
    privOpen();
  });
  $('.retur').addEventListener('click', e => privClose(!e.detail));
  if (location.hash === '#privatliv') {
    history.replaceState(history.state, '', location.pathname + location.search);
    privOpen();
  }
  addEventListener('resize', () => {
    if (privOn) privFit();
  });

  $('.again').addEventListener('click', () => start(cur));
  $('.back').addEventListener('click', back);
  $('.x').addEventListener('click', () => pause(true));
  $('.go-on').addEventListener('click', () => pause(false));
  $('.quit').addEventListener('click', back);

  const space = $('.space'),
    spaceGl = $('.space canvas'),
    footEl = $('footer');
  let spaceOn = false,
    spaceFull = false,
    spaceApp = null,
    spaceTs = [],
    hush2 = () => {},
    breathing = false;
  const sayBox = $('.space-say'),
    sayEl = $('.space-say .typed');
  for (const ch of $('.space-say .sr').textContent) {
    const c = document.createElement(ch === '\n' ? 'br' : 'span');
    if (ch !== '\n') c.textContent = ch;
    sayEl.append(c);
  }
  const sayChars = [...sayEl.querySelectorAll('span')];
  let sayT = 0;
  const unsay = () => {
    clearTimeout(sayT);
    sayBox.classList.remove('gone', 'done');
    for (const c of sayChars) c.classList.remove('on');
  };
  const typeSay = () => {
    unsay();
    if (still) {
      for (const c of sayChars) c.classList.add('on');
      sayBox.classList.add('done');
      return;
    }
    let i = 0;
    const next = () => {
      if (!spaceOn) return;
      const c = sayChars[i++];
      c.classList.add('on');
      if (i >= sayChars.length) {
        sayBox.classList.add('done');
        return;
      }
      sayT = setTimeout(
        next,
        c.textContent === ',' ? 300 : c.textContent === ' ' ? 70 : 32 + Math.random() * 30,
      );
    };
    sayT = setTimeout(next, 1700);
  };
  const deep = on => {
    root.classList.toggle('deep', on);
    if (theme) theme.content = on ? '#03040a' : theme0;
  };
  const breathe = () => {
    if (breathing || !spaceOn || !snd.live || space.classList.contains('boom')) return;
    breathing = true;
    hush2 = snd.breathe();
  };
  const landHome = () => {
    if (!spaceOn) return;
    spaceOn = false;
    spaceFull = false;
    spaceTs.forEach(clearTimeout);
    spaceTs = [];
    space.hidden = true;
    space.classList.remove('ready', 'boom', 'calm', 'fade', 'marked', 'swap');
    hdrOff();
    hush2();
    unsay();
    if (spaceApp) spaceApp.stop();
    deep(false);
    root.classList.remove('in-space', 'veil');
    if (!root.classList.contains('enter')) root.classList.remove('pre');
    setTimeout(() => root.classList.remove('pre', 'enter'), 1500);
    crew.main.inert = false;
    footEl.inert = false;
    if (document.activeElement && document.activeElement !== document.body)
      document.activeElement.blur();
    if (!still) squish();
  };
  const startSpace = () => {
    spaceOn = true;
    spaceFull = true;
    crew.main.inert = true;
    footEl.inert = true;
    root.classList.add('in-space', 'pre', 'veil');
    deep(true);
    inkMark();
    hdrInit();
    const bail = () => {
      if (spaceOn && !space.classList.contains('fade')) {
        deep(false);
        spaceFull = false;
        root.classList.remove('pre', 'veil');
        space.classList.add('fade');
        spaceTs.push(setTimeout(landHome, 850));
      }
    };
    spaceTs.push(setTimeout(bail, 45000));
    import(new URL(`assets/bollenaut.js?v=${V}`, location.href).href)
      .then(m => {
        if (!spaceOn) return;
        spaceApp = m.create(
          spaceGl,
          still,
          (window.bmoGlb || Promise.resolve(null)).then(b => b || 'assets/bollenaut.glb'),
          {
            boom: boomSpace,
            launch: () => {
              clearTimeout(sayT);
              sayBox.classList.add('gone');
            },
          },
        );
        spaceApp.ready.then(
          () =>
            spaceTs.push(
              setTimeout(() => {
                let n = 0;
                const t = performance.now(),
                  f = () => {
                    if (!spaceOn) return;
                    n++;
                    const e = performance.now() - t;
                    if (e < 1500) requestAnimationFrame(f);
                    else if (n < 18 && e < 2500) bail();
                  };
                requestAnimationFrame(f);
              }, 600),
            ),
          bail,
        );
        spaceApp.start();
        space.classList.add('ready');
        spaceTs.push(setTimeout(typeSay, still ? 0 : 2650));
        breathe();
      })
      .catch(bail);
    for (const ev of ['pointerdown', 'touchend'])
      space.addEventListener(
        ev,
        () => {
          snd.init().then(breathe);
        },
        { passive: true },
      );
    space.focus({ preventScroll: true });
  };
  let inked = false;
  const inkMark = () => {
    if (inked) return;
    inked = true;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 640;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, 640, 640);
      const d = g.getImageData(0, 0, 640, 640),
        px = d.data;
      for (let i = 0; i < px.length; i += 4) {
        const m = (px[i] - (px[i + 1] + px[i + 2]) / 2) / 255;
        px[i + 3] = Math.round(clamp((m - 0.18) / 0.35, 0, 1) * px[i + 3]);
        px[i] = 43;
        px[i + 1] = 29;
        px[i + 2] = 20;
      }
      g.putImageData(d, 0, 0);
      $('.space-mark .ink').src = c.toDataURL('image/png');
    };
    img.src = 'assets/bmo-logo.webp';
  };
  const HDR_WGSL = `struct U { c: vec2f, res: vec2f, t: f32, a: f32, b: f32, d: f32 };
@group(0) @binding(0) var<uniform> u: U;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  var p = array(vec2f(-1, -3), vec2f(-1, 1), vec2f(3, 1));
  return vec4f(p[i], 0, 1);
}
@fragment fn fs(@builtin(position) q: vec4f) -> @location(0) vec4f {
  let c = u.c;
  let s = u.res;
  let far = max(max(length(c), length(c - vec2f(s.x, 0))), max(length(c - vec2f(0, s.y)), length(c - s)));
  let r = length(q.xy - c) / far;
  var col = mix(vec3f(1.0, 0.953, 0.769), vec3f(1.0, 0.706, 0.247), clamp(r / 0.09, 0.0, 1.0));
  col = mix(col, vec3f(1.0, 0.388, 0.173), clamp((r - 0.09) / 0.23, 0.0, 1.0));
  col = mix(col, vec3f(0.878, 0.314, 0.114), clamp((r - 0.32) / 0.43, 0.0, 1.0));
  col = mix(col, vec3f(0.784, 0.275, 0.102), clamp((r - 0.75) / 0.25, 0.0, 1.0));
  let t = max(u.t, 0.0);
  let k = select(0.0, 1.0, u.t >= 0.0);
  let w = 0.05 + 0.22 * (1.0 - exp(-t * 2.2));
  let heat = k * 0.4 * exp(-t * 1.3);
  let core = k * 1.6 * exp(-t * 1.5) * exp(-(r * r) / (w * w));
  return vec4f(col * (1.0 + heat) + vec3f(1.0, 0.95, 0.82) * core, 1.0);
}`;
  let hdr = null;
  const hdrInit = () => {
    if (hdr || still || !navigator.gpu || !matchMedia('(dynamic-range: high)').matches) return;
    hdr = (async () => {
      const a = await navigator.gpu.requestAdapter();
      if (!a) return null;
      const d = await a.requestDevice();
      const cv = document.createElement('canvas');
      cv.className = 'space-hdr';
      cv.hidden = true;
      $('.space-fire').append(cv);
      const ctx = cv.getContext('webgpu');
      ctx.configure({
        device: d,
        format: 'rgba16float',
        alphaMode: 'opaque',
        toneMapping: { mode: 'extended' },
      });
      const m = d.createShaderModule({ code: HDR_WGSL });
      const pipe = d.createRenderPipeline({
        layout: 'auto',
        vertex: { module: m, entryPoint: 'vs' },
        fragment: { module: m, entryPoint: 'fs', targets: [{ format: 'rgba16float' }] },
      });
      const buf = d.createBuffer({
        size: 32,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      const bind = d.createBindGroup({
        layout: pipe.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: buf } }],
      });
      const h = { d, cv, ctx, pipe, buf, bind, raf: 0 };
      d.lost.then(() => {
        cv.remove();
        hdr = null;
      });
      return h;
    })().catch(() => null);
  };
  const hdrOff = () => {
    if (hdr)
      hdr.then(h => {
        if (h) {
          cancelAnimationFrame(h.raf);
          h.raf = 0;
          h.cv.hidden = true;
        }
      });
  };
  const hdrBoom = (x, y) => {
    if (hdr)
      hdr.then(h => {
        if (!h || !spaceOn) return;
        const s = Math.min(devicePixelRatio || 1, 2) * 0.5,
          w = Math.max(1, Math.round(innerWidth * s)),
          ht = Math.max(1, Math.round(innerHeight * s));
        if (h.cv.width !== w || h.cv.height !== ht) {
          h.cv.width = w;
          h.cv.height = ht;
        }
        const t0 = performance.now();
        const draw = now => {
          const t = (now - t0) / 1000,
            end = t >= 3;
          h.d.queue.writeBuffer(
            h.buf,
            0,
            new Float32Array([x * s, y * s, w, ht, end ? -1 : t, 0, 0, 0]),
          );
          const e = h.d.createCommandEncoder();
          const r = e.beginRenderPass({
            colorAttachments: [
              {
                view: h.ctx.getCurrentTexture().createView(),
                loadOp: 'clear',
                storeOp: 'store',
                clearValue: [0, 0, 0, 1],
              },
            ],
          });
          r.setPipeline(h.pipe);
          r.setBindGroup(0, h.bind);
          r.draw(3);
          r.end();
          h.d.queue.submit([e.finish()]);
          h.cv.hidden = false;
          h.raf = end ? 0 : requestAnimationFrame(draw);
        };
        h.raf = requestAnimationFrame(draw);
      });
  };
  function boomSpace(x, y) {
    if (!spaceOn) return;
    if (still) {
      deep(false);
      spaceFull = false;
      root.classList.remove('pre', 'veil');
      space.classList.add('fade');
      spaceTs = [setTimeout(landHome, 850)];
      return;
    }
    snd.boom(1);
    space.style.setProperty('--bx', `${Math.round(x)}px`);
    space.style.setProperty('--by', `${Math.round(y)}px`);
    space.classList.add('boom');
    hush2();
    hdrBoom(x, y);
    spaceTs = [
      setTimeout(() => space.classList.add('marked'), 1300),
      setTimeout(() => {
        deep(false);
        spaceFull = false;
        const m = $('.space-mark').getBoundingClientRect(),
          l = $('.logo img').getBoundingClientRect();
        space.style.setProperty('--sx', `${Math.round(l.left + l.width / 2 - innerWidth / 2)}px`);
        space.style.setProperty('--sy', `${Math.round(l.top + l.height / 2 - innerHeight / 2)}px`);
        space.style.setProperty('--ss', (l.width / (m.width || 1)).toFixed(4));
        space.classList.add('swap', 'calm');
      }, 3500),
      setTimeout(() => root.classList.add('enter'), 4300),
      setTimeout(landHome, 5050),
    ];
  }
  if (root.classList.contains('no-space')) space.hidden = true;
  else startSpace();

  const kortBtn = $('a[href="kort/"]'),
    kortLag = $('.kortlag'),
    portal = $('.portal');
  let ramme = null,
    kortOn = false,
    kortKlar = null,
    tilKnap = false,
    koe = Promise.resolve();
  const koer = f => {
    koe = koe.then(f).catch(e => console.error(e));
  };
  const midt = el => {
    const r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  };
  const fuld = ([x, y]) =>
    Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 2;
  const ring = (r, [x, y]) => `circle(${r}px at ${Math.round(x)}px ${Math.round(y)}px)`;
  const daek = (a, b, ms, ease) => {
    for (const an of portal.getAnimations()) an.cancel();
    return portal.animate({ clipPath: [a, b] }, { duration: ms, easing: ease, fill: 'forwards' })
      .finished;
  };
  const slukPortal = async (under, af) => {
    portal.style.background = getComputedStyle(under).backgroundColor;
    await new Promise(ok => setTimeout(ok, 500));
    af();
    portal.style.background = '';
  };
  const vent = ms => new Promise(ok => setTimeout(ok, ms));
  const dyk = () => !still && !sheet.matches;
  const tegn = m => {
    const t = document.createElement('template');
    t.innerHTML = html(m);
    return t.content.firstChild;
  };
  const SKYD =
    'M36 100A25 25 0 0 1 34 52A32 32 0 0 1 90 30A36 36 0 0 1 156 46A29 29 0 0 1 172 100Z';
  const SKY = tegn(
    `<svg viewBox="6 10 188 98" aria-hidden="true"><path class="s" transform="translate(4 4)" d="${SKYD}"/><path d="${SKYD}"/></svg>`,
  );
  const FLY = tegn(
    '<svg class="fly" viewBox="0 0 130 64" aria-hidden="true"><path class="o" d="M12 30 6 8h14l14 20Z"/><path d="M10 34c0-7 8-10 20-10h62c12 0 22 5 24 11-2 6-12 10-24 10H30c-12 0-20-4-20-11z"/><circle class="c" cx="52" cy="32" r="3.5"/><circle class="c" cx="66" cy="32" r="3.5"/><circle class="c" cx="80" cy="32" r="3.5"/><path class="o" d="M14 36h16l-6 8h-8z"/><path class="o" d="M56 38h26l-10 20H60z"/><path class="k prop" d="M118 19c3 5 3 27 0 32-3-5-3-27 0-32z"/><circle class="k" cx="118" cy="35" r="3"/></svg>',
  );
  const film = () => {
    const f = document.createElement('div');
    f.className = 'dyk';
    document.body.append(f);
    return f;
  };
  const flyv = (f, ind) => {
    const p = FLY.cloneNode(true),
      w = innerWidth,
      h = innerHeight,
      m = ind ? 1 : -1,
      a = ind ? -200 : w + 200,
      z = ind ? w + 200 : -200;
    const k = (x, y, r) => ({
      transform: `translate(${Math.round(x)}px,${Math.round(y)}px) rotate(${r * m}deg) scaleX(${m})`,
    });
    f.append(p);
    p.animate(
      [k(a, h * 0.42, -6), { ...k((a + z) / 2, h * 0.3, -2), offset: 0.5 }, k(z, h * 0.2, -7)],
      { duration: 2300, easing: 'cubic-bezier(.35,.15,.65,.85)', fill: 'both' },
    );
  };
  const puf = (f, [x, y], ud) => {
    const s = SKY.cloneNode(true),
      d = Math.hypot(innerWidth, innerHeight),
      a = Math.random() * Math.PI * 2,
      m = Math.random() < 0.5 ? -1 : 1,
      k = 2.6 + Math.random() * 2;
    const p = (r, sc) =>
      `translate(${Math.round(x + Math.cos(a) * r)}px,${Math.round(y + Math.sin(a) * r * 0.8)}px) translate(-50%,-50%) scale(${m * sc},${sc})`;
    f.prepend(s);
    s.animate(
      [
        { transform: p(d * (0.03 + Math.random() * 0.12), 0.3), opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { transform: p(d * (0.75 + Math.random() * 0.4), k), opacity: 1 },
      ],
      {
        duration: 950 + Math.random() * 350,
        easing: 'cubic-bezier(.55,0,.85,.55)',
        direction: ud ? 'normal' : 'reverse',
        fill: 'both',
      },
    ).finished.then(
      () => s.remove(),
      () => s.remove(),
    );
  };
  const skyer = (f, pkt, ud) => {
    let n = 0,
      t = 0;
    const tik = () => {
      puf(f, pkt, ud);
      if (n < 8) puf(f, pkt, ud);
      n++;
      t = setTimeout(tik, n < 10 ? 70 : 160);
    };
    tik();
    return () => clearTimeout(t);
  };
  const skub = ([x, y], ind) =>
    [$('.rain'), crew.main, footEl, sndBtn].filter(Boolean).map(e => {
      const r = e.getBoundingClientRect();
      e.style.transformOrigin = `${Math.round(x - r.left)}px ${Math.round(y - r.top)}px`;
      return e.animate(
        [
          { scale: '1', filter: 'blur(0)', opacity: 1 },
          { scale: '7', filter: 'blur(10px)', opacity: 0 },
        ],
        {
          duration: 1000,
          easing: 'cubic-bezier(.6,0,.9,.5)',
          direction: ind ? 'normal' : 'reverse',
          fill: 'forwards',
        },
      );
    });
  const ryd = an => {
    for (const a of an) {
      a.cancel();
      a.effect.target.style.transformOrigin = '';
    }
  };
  const tilKort = v => ramme?.contentWindow?.postMessage({ dyk: v }, location.origin);
  const dykInd = async () => {
    const b = midt(kortBtn),
      f = film(),
      klar = ramme.contentDocument?.documentElement.classList.contains('klar');
    tilKort('op');
    flyv(f, true);
    const an = skub(b, true);
    await vent(220);
    const stop = skyer(f, b, true);
    await Promise.all([klarKort(), vent(530)]);
    kortKlar = null;
    tilKort('op');
    if (!klar) await vent(500);
    lagVis(true);
    kortLag.animate({ opacity: [0, 1] }, { duration: 450, easing: 'ease-out' });
    tilKort('ned');
    await vent(350);
    stop();
    await vent(1100);
    hjemEl()?.animate({ scale: [1.3, 0.9, 1] }, { duration: 450, easing: 'ease-out' });
    await vent(400);
    f.remove();
    ryd(an);
  };
  const dykUd = async () => {
    const b = midt(kortBtn),
      f = film();
    tilKort('hiv');
    flyv(f, false);
    await vent(300);
    const stop = skyer(f, b, false);
    await vent(400);
    const an = skub(b, false);
    kortLag.animate({ opacity: [1, 0] }, { duration: 450, easing: 'ease-in' });
    lagVis(false);
    kortOn = false;
    if (tilKnap) kortBtn.focus({ preventScroll: true });
    tilKnap = false;
    await vent(450);
    stop();
    await vent(550);
    kortBtn.animate({ scale: [0.85, 1.08, 1] }, { duration: 420, easing: 'ease-out' });
    await vent(820);
    f.remove();
    ryd(an);
  };
  const hjemEl = () => ramme?.contentDocument?.querySelector('.hjem') || null;
  const hjemPkt = () => {
    const h = hjemEl();
    if (!h) return [44, 44];
    const [x, y] = midt(h),
      f = ramme.getBoundingClientRect();
    return [f.left + x, f.top + y];
  };
  const lavRamme = () => {
    if (ramme) return;
    ramme = document.createElement('iframe');
    ramme.title = 'Bollekortet';
    ramme.allow = 'geolocation';
    ramme.src = '/kort/';
    ramme.addEventListener('load', kant);
    kortLag.append(ramme);
  };
  const kant = () => {
    if (!ramme?.contentWindow) return;
    const s = getComputedStyle(kortLag);
    ramme.contentWindow.postMessage(
      { kant: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(parseFloat) },
      location.origin,
    );
  };
  addEventListener('resize', kant);
  const klarKort = () =>
    new Promise(ok => {
      if (ramme.contentDocument?.documentElement.classList.contains('klar')) return ok();
      kortKlar = ok;
      setTimeout(ok, 6000);
    });
  const lagVis = on => {
    kortLag.classList.toggle('vis', on);
    kortLag.inert = !on;
    crew.main.inert = footEl.inert = sndBtn.inert = on;
    root.classList.toggle('kort', on);
    document.title = on ? 'Bollekortet' : title0;
  };
  const aabnKort = async () => {
    if (kortOn) return;
    kortOn = true;
    lavRamme();
    if (dyk()) {
      await dykInd();
      ramme.contentWindow.postMessage('kort-vist', location.origin);
      ramme.focus();
      return;
    }
    const b = midt(kortBtn);
    if (!still) {
      portal.classList.add('on');
      await daek(ring(0, b), ring(fuld(b), b), 560, 'cubic-bezier(.25,0,.2,1)');
    }
    lagVis(true);
    if (!still) {
      await klarKort();
      kortKlar = null;
      await daek(ring(fuld(b), b), ring(0, hjemPkt()), 700, 'cubic-bezier(.65,0,.35,1)');
      hjemEl()?.animate({ scale: [1.3, 0.9, 1] }, { duration: 450, easing: 'ease-out' });
    }
    ramme.contentWindow.postMessage('kort-vist', location.origin);
    ramme.focus();
    if (!still) await slukPortal(kortLag, () => portal.classList.remove('on'));
  };
  const lukKort = async () => {
    if (!kortOn) return;
    if (dyk()) return dykUd();
    const l = hjemPkt();
    if (!still) {
      portal.classList.add('on');
      await daek(ring(0, l), ring(fuld(l), l), 480, 'cubic-bezier(.25,0,.2,1)');
    }
    lagVis(false);
    kortOn = false;
    if (tilKnap) kortBtn.focus({ preventScroll: true });
    tilKnap = false;
    if (!still) {
      const b = midt(kortBtn);
      await daek(ring(fuld(l), l), ring(0, b), 640, 'cubic-bezier(.65,0,.35,1)');
      kortBtn.animate({ scale: [0.85, 1.08, 1] }, { duration: 420, easing: 'ease-out' });
      await slukPortal(root, () => portal.classList.remove('on'));
    }
  };
  kortBtn.addEventListener('pointerenter', lavRamme, { once: true });
  kortBtn.addEventListener('focus', lavRamme, { once: true });
  kortBtn.addEventListener('click', e => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (history.state?.kort) return;
    const stem = Boolean(e.target.closest('.stemsk'));
    history.pushState({ kort: 1 }, '', stem ? '/kort/#stem' : '/kort/');
    koer(async () => {
      await aabnKort();
      if (!stem) return;
      await klarKort();
      kortKlar = null;
      ramme.contentWindow.postMessage({ vis: 'stem' }, location.origin);
    });
  });
  addEventListener('popstate', e => koer(e.state?.kort ? aabnKort : lukKort));
  addEventListener('message', e => {
    if (!ramme || e.source !== ramme.contentWindow || e.origin !== location.origin) return;
    if (e.data === 'kort-klar' && kortKlar) kortKlar();
    if (e.data === 'kort-hjem' || e.data === 'kort-hjem-tast') {
      tilKnap = e.data === 'kort-hjem-tast';
      if (history.state?.kort) history.back();
      else koer(lukKort);
    }
  });
  if (root.classList.contains('fra-kort'))
    koer(async () => {
      const tast = root.classList.contains('fra-tast');
      root.classList.remove('fra-tast');
      if (!still) {
        await Promise.race([document.fonts?.ready, new Promise(ok => setTimeout(ok, 800))]);
        await new Promise(ok => requestAnimationFrame(ok));
        const b = midt(kortBtn);
        await daek(ring(fuld(b), b), ring(0, b), 640, 'cubic-bezier(.65,0,.35,1)');
      }
      if (tast) kortBtn.focus({ preventScroll: true });
      if (still) root.classList.remove('fra-kort');
      else {
        kortBtn.animate({ scale: [0.85, 1.08, 1] }, { duration: 420, easing: 'ease-out' });
        await slukPortal(root, () => root.classList.remove('fra-kort'));
      }
    });
  addEventListener('storage', e => {
    if (e.key === 'bmo-mode' && !turning) setMode(e.newValue === 'dark');
  });
  addEventListener('pageshow', e => {
    if (e.persisted && !turning) setMode(store.get('bmo-mode') === 'dark');
  });

  console.log(
    '%c' +
      String.raw`
 ____   __  __    ___
| __ ) |  \/  |  / _ \
|  _ \ | |\/| | | | | |
| |_) || |  | | | |_| |
|____/ |_|  |_|  \___/
`,
    'color:#FF632C;font:700 14px/1.15 monospace',
  );
  console.log('%cHej udvikler.', 'font:700 18px system-ui,sans-serif;color:#2B1D14');
  console.log(
    '%cDu har fundet bagdøren til bageriet. Skriv det hemmelige ord på siden for en overraskelse: tre bogstaver, du kender dem allerede.\nPå mobilen: tryk ti gange hurtigt på logoet.\nOg highscoren? Serveren tjekker hver eneste score, så snyd med måde.',
    'font:13px/1.6 system-ui,sans-serif;color:#6B5A4C',
  );

  Promise.all([1, 2, 3, 4, 5, 6].map(i => load(`assets/bun-${i}.svg`)))
    .then(imgs => {
      for (const img of imgs) {
        sprites.push(bake(img));
        burnt.push(bake(img, 'rgba(40,20,8,.62)'));
        golden.push(bake(img, 'rgba(255,200,30,.5)'));
      }
      resize();
      if (document.fonts) document.fonts.load('36px "Caveat Brush"');
      requestAnimationFrame(t => {
        last = t;
        frame(t);
      });
    })
    .catch(() => {
      playBtn.hidden = true;
    });
  resize();
})();

(() => {
  const knap = document.querySelector('.pirat-ind'),
    lag = document.querySelector('.pirat');
  if (!knap || !lag) return;
  const vid = lag.querySelector('video'),
    osd = lag.querySelector('.pirat-osd');
  const mode = lag.querySelector('.pirat-mode'),
    fyld = lag.querySelector('.pirat-bar i'),
    tid = lag.querySelector('.pirat-tid'),
    lyd = lag.querySelector('.pirat-lyd');
  const bag = [...document.querySelectorAll('main, footer')];
  let aktiv = false,
    maks = 0,
    spolTil = 0,
    retning = 0,
    vagt = 0,
    fingerY = null,
    tast = false;
  const fmt = s => {
    s = Math.max(0, Math.floor(s));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const opdater = () => {
    const d = vid.duration,
      t = vid.currentTime;
    const spoler = performance.now() < spolTil;
    mode.textContent = spoler ? (retning > 0 ? '▶▶ FF' : '◀◀ REW') : '▶ PLAYING';
    mode.classList.toggle('blink', !spoler);
    if (!d) return;
    fyld.style.width = `${Math.min(1, t / d) * 100}%`;
    tid.textContent = `${fmt(t)}  -${fmt(d - t)}`;
    osd.classList.toggle('vaek', t > d - 2);
  };
  const varm = () => {
    if (vid.preload === 'auto') return;
    vid.preload = 'auto';
    vid.load();
  };
  const slut = () => {
    if (!aktiv) return;
    aktiv = false;
    clearTimeout(vagt);
    const t0 = performance.now();
    const daemp = () => {
      const k = (performance.now() - t0) / 1400;
      vid.volume = Math.max(0, 1 - k);
      if (k < 1) requestAnimationFrame(daemp);
    };
    daemp();
    lag.classList.add('ud');
    setTimeout(() => {
      vid.pause();
      document.dispatchEvent(new CustomEvent('pirat', { detail: false }));
      bag.forEach(x => {
        x.inert = false;
      });
      if (tast) knap.focus({ preventScroll: true });
      lag.classList.add('lys');
      setTimeout(() => {
        lag.hidden = true;
        lag.classList.remove('ind', 'ud', 'lys');
        osd.classList.remove('vaek');
      }, 1850);
    }, 1500);
  };
  const start = e => {
    if (aktiv || !lag.hidden) return;
    aktiv = true;
    tast = e.detail === 0;
    maks = 0;
    spolTil = 0;
    varm();
    document.dispatchEvent(new CustomEvent('pirat', { detail: true }));
    lag.hidden = false;
    try {
      vid.currentTime = 0;
    } catch (e) {}
    vid.volume = 1;
    fyld.style.width = '0%';
    tid.textContent = '0:00  -0:00';
    opdater();
    bag.forEach(x => {
      x.inert = true;
    });
    lyd.focus({ preventScroll: true });
    requestAnimationFrame(() => requestAnimationFrame(() => lag.classList.add('ind')));
    const p = vid.play();
    if (p && p.catch) p.catch(slut);
    vagt = setTimeout(slut, 60000);
  };
  const spol = delta => {
    if (!aktiv || !vid.duration || !delta) return;
    retning = delta > 0 ? 1 : -1;
    const skridt = Math.min(Math.abs(delta) * 0.004, 0.55) * (retning > 0 ? 1 : 1.35);
    const t = Math.max(
      Math.max(0, maks - 6),
      Math.min(vid.currentTime + retning * skridt, vid.duration - 0.05),
    );
    vid.currentTime = t;
    maks = Math.max(maks, t);
    spolTil = performance.now() + 650;
    opdater();
  };
  vid.addEventListener('timeupdate', () => {
    if (!aktiv) return;
    maks = Math.max(maks, vid.currentTime);
    opdater();
    if (vid.duration && vid.currentTime >= vid.duration - 1.5) slut();
  });
  vid.addEventListener('ended', slut);
  addEventListener(
    'wheel',
    e => {
      if (aktiv) {
        e.preventDefault();
        spol(e.deltaY);
      }
    },
    { passive: false },
  );
  addEventListener(
    'touchstart',
    e => {
      fingerY = aktiv ? e.touches[0].clientY : null;
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    e => {
      if (!aktiv || fingerY === null) return;
      e.preventDefault();
      const y = e.touches[0].clientY;
      spol((fingerY - y) * 3);
      fingerY = y;
    },
    { passive: false },
  );
  addEventListener(
    'keydown',
    e => {
      if (!aktiv) return;
      if (e.key === 'Escape') slut();
      else if (e.key === 'Tab' || (e.target === lyd && (e.key === 'Enter' || e.key === ' ')))
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  lyd.addEventListener('click', () => {
    vid.muted = !vid.muted;
    lyd.classList.toggle('fra', vid.muted);
    lyd.setAttribute('aria-label', vid.muted ? 'Slå lyden til' : 'Slå lyden fra');
  });
  knap.addEventListener('pointerenter', varm);
  knap.addEventListener('click', start);
})();
