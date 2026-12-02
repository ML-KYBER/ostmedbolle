window.bmoSpil.rytme = k => {
  const { ctx, stage, store, still, fine, sprites, burnt, golden, clamp, burst, pop, drawBun, INK, BREAD } = k;
  const KEYS = { d: 0, f: 1, j: 2, k: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };
  const LABEL = ['D', 'F', 'J', 'K'];
  const LV = [
    { id: 'let', name: 'Let', grid: 4, gap: 0.42, rate: 1.3, travel: 1.75, holds: false, chords: false, fail: false, factor: 0.7, win: 1.25 },
    { id: 'normal', name: 'Normal', grid: 2, gap: 0.2, rate: 2.3, travel: 1.4, holds: true, chords: false, fail: true, factor: 0.85, win: 1 },
    { id: 'svaer', name: 'Svær', grid: 1, gap: 0.11, rate: 3.6, travel: 1.15, holds: true, chords: true, fail: true, factor: 1, win: 1 }
  ];
  const WIN = [0.045, 0.09, 0.135], VAL = [1, 0.7, 0.4], WORD = ['Perfekt!', 'God', 'OK'], TINT = ['#C98A00', '#E0501D', '#6B5A4C'];
  const DISCO = ['#FF3EA5', '#2EE6FF', '#7ACC1F', '#FFB43F', '#9B5CFF', '#FF632C'], DOT = ['#FF632C', '#FFB43F', '#C98443', '#2B1D14'];
  const CHEESE = ['#FFD54A', '#FFB43F', '#FFF1B8'];
  const BW = [1, 0.85, 0.9, 0.6], MB = [0.25, 0, 0.1, 0];
  const CSS = '.ry{position:absolute;inset:0;display:grid;place-items:center;padding:calc(var(--top,4rem) + .25rem) 1rem 1rem;overflow-y:auto}'
    + '.ry .card{max-height:none}'
    + '.ry h2{font:400 2.3rem/1 "Caveat Brush",cursive;color:var(--orange-dark)}'
    + '.ry-sub{margin:.35rem auto .85rem;color:var(--ink-soft)}'
    + '.ry-label{margin:0 auto .45rem;font-size:.85rem;font-weight:700;color:var(--ink-soft)}'
    + '.ry-songs{display:grid;gap:.35rem;margin-bottom:1rem}'
    + '.ry-song{display:grid;grid-template-columns:1fr auto;align-items:center;column-gap:.6rem;width:100%;min-height:3.2rem;padding:.5rem .75rem;font:inherit;color:var(--ink);text-align:left;background:none;border:2px solid transparent;border-radius:.75rem;cursor:pointer;transition:background .15s}'
    + '.ry-song b{font:400 1.45rem/1.05 "Caveat Brush",cursive}'
    + '.ry-song span{font-size:.85rem;font-weight:700;color:var(--ink-soft)}'
    + '.ry-song small{grid-column:1/3;font-size:.82rem;color:var(--ink-soft)}'
    + '.ry-song[aria-checked=true]{background:var(--cheese);border-color:var(--ink);box-shadow:2px 2px 0 var(--ink)}'
    + '.ry-song[aria-checked=true] span,.ry-song[aria-checked=true] small{color:var(--ink)}'
    + '@media (hover:hover){.ry-song:hover{background:rgba(255,180,63,.25)}.ry-song[aria-checked=true]:hover{background:var(--cheese)}}'
    + '.ry-lv{display:flex;justify-content:center;gap:.4rem;margin-bottom:1.15rem}'
    + '.ry-lv button{min-height:2.75rem;padding:.4rem 1rem;font:700 .9rem/1 "DM Sans",system-ui,sans-serif;color:var(--ink);background:var(--paper);border:2px solid var(--ink);border-radius:999px;cursor:pointer}'
    + '.ry-lv button[aria-checked=true]{background:var(--ink);color:var(--paper)}'
    + '.ry-tip{margin:.9rem auto .1rem;font-size:.85rem;color:var(--ink-soft)}'
    + '.ry-link{min-height:2.75rem;padding:.4rem .8rem;font:700 .875rem/1 "DM Sans",system-ui,sans-serif;color:var(--ink);background:none;border:0;text-decoration:underline;text-underline-offset:.2em;cursor:pointer}'
    + '.ry-song:focus-visible,.ry-lv button:focus-visible,.ry-link:focus-visible,.ry-pad:focus-visible{outline:3px solid var(--ink);outline-offset:3px}'
    + '.ry-wave{display:block;width:100%;height:4.5rem;margin:.9rem 0 .6rem}'
    + '.ry-step{min-height:1.5em;font-weight:700;color:var(--ink)}'
    + '.ry-chips{display:flex;justify-content:center;flex-wrap:wrap;gap:.5rem;min-height:2.2rem;margin-top:.6rem}'
    + '.ry-chips span{padding:.3rem .8rem;font-weight:700;font-size:.9rem;background:var(--cheese);border:2px solid var(--ink);border-radius:999px;box-shadow:2px 2px 0 var(--ink);animation:ry-pop .45s cubic-bezier(.3,1.6,.5,1) both}'
    + '.ry-chips span+span{animation-delay:.15s}'
    + '.ry-rate{display:inline-block;margin:.1rem 0 .7rem;padding:.35rem 1rem .2rem;font:400 3.4rem/1 "Caveat Brush",cursive;color:var(--ink);background:var(--cheese);border:2px solid var(--ink);border-radius:.8rem;box-shadow:4px 4px 0 var(--ink);transform:rotate(-5deg);animation:ry-pop .5s cubic-bezier(.3,1.6,.5,1) both}'
    + '.ry-rate small{font-size:1.6rem}'
    + '.ry-stats{display:grid;grid-template-columns:1fr 1fr;gap:.4rem .9rem;margin:.9rem 0 1.1rem;text-align:left}'
    + '.ry-stats div{display:flex;justify-content:space-between;gap:.5rem;padding-bottom:.2rem;border-bottom:1px dashed rgba(43,29,20,.25)}'
    + '.ry-stats dt{color:var(--ink-soft)}'
    + '.ry-stats dd{margin:0;font-weight:700}'
    + '.ry-note{margin:-.3rem auto .9rem;font:400 1.6rem/1 "Caveat Brush",cursive;color:var(--orange-dark)}'
    + '.ry-pad{display:grid;place-items:center;align-content:center;gap:.35rem;width:9.5rem;height:9.5rem;margin:.3rem auto .8rem;font:700 .9rem/1 "DM Sans",system-ui,sans-serif;color:var(--ink);background:var(--paper);border:2px solid var(--ink);border-radius:50%;box-shadow:4px 4px 0 var(--ink);cursor:pointer;touch-action:manipulation}'
    + '.ry-pad img{width:5.2rem;transition:transform .08s ease-out}'
    + '.ry-pad.beat img{transform:translateY(-6px) scale(1.15)}'
    + '.ry-row{display:flex;justify-content:center;flex-wrap:wrap;gap:.6rem;margin-bottom:.4rem}'
    + '@keyframes ry-pop{from{opacity:0;transform:scale(.4) rotate(-12deg)}}'
    + '@media (prefers-reduced-motion:reduce){.ry-chips span,.ry-rate{animation:none}.ry-pad img{transition:none}}';
  const feats = new Map(), charts = new Map();
  let S = null, css = null, ac = null, buf = null, bufSrc = '';

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const btn = (cls, text) => { const b = el('button', cls, text); b.type = 'button'; return b; };
  const fmt = n => Math.round(n).toLocaleString('da-DK');
  const nap = ms => new Promise(r => setTimeout(r, ms));
  const quant = (a, p) => { const v = Array.from(a).filter(x => x > 0).sort((x, y) => x - y); return v.length ? v[Math.min(v.length - 1, Math.floor(p * v.length))] : 0; };
  const songs = () => [...document.querySelectorAll('#sange .track')].map(b => ({ src: b.dataset.src, title: b.querySelector('b').textContent, len: b.querySelector('span') ? b.querySelector('span').textContent : '', slug: b.dataset.src.replace(/^.*\/|\.[a-z0-9]+$/gi, '') }));
  const recKey = (s, lv) => `bmo-rytme-${s.slug}-${lv.id}`;
  const show = node => { stage.style.setProperty('--top', `${Math.round(k.top)}px`); stage.replaceChildren(node); stage.hidden = false; };
  const hide = () => { stage.replaceChildren(); stage.hidden = true; };

  const audio = () => {
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      try { ac = new C({ latencyHint: 'interactive' }); } catch (e) { ac = new C(); }
    }
    if (navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch (e) {}
    if (ac.state === 'suspended') ac.resume();
    return ac;
  };
  const bus = () => { if (!S.out) { S.out = ac.createGain(); S.out.connect(ac.destination); } return S.out; };
  const unbus = () => { if (S && S.out) { S.out.disconnect(); S.out = null; } };
  const click = (t, hi) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle';
    o.frequency.value = hi ? 1560 : 1040;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(hi ? 0.5 : 0.32, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g); g.connect(bus());
    o.start(t); o.stop(t + 0.09);
  };
  const clock = now => {
    const o = ac.getOutputTimestamp ? ac.getOutputTimestamp() : null;
    if (o && o.performanceTime > 0 && o.contextTime > 0) return o.performanceTime < S.since ? null : o.contextTime + (now - o.performanceTime) / 1000;
    return ac.currentTime - (ac.outputLatency || ac.baseLatency || 0);
  };
  const tick = now => {
    const c = clock(now), pred = S.vis + (now - S.vt) / 1000;
    if (c !== null) {
      const target = c - S.t0 - S.lag;
      S.vis = !S.vt || Math.abs(target - pred) > 0.06 ? target : pred + (target - pred) * 0.15;
    }
    S.vt = now;
  };

  const load = async src => {
    if (buf && bufSrc === src) return buf;
    buf = null; bufSrc = '';
    const r = await fetch(src);
    if (!r.ok) throw new Error('load');
    const data = await r.arrayBuffer();
    const b = await new Promise((ok, no) => { const p = ac.decodeAudioData(data, ok, no); if (p && p.then) p.then(ok, no); });
    buf = b; bufSrc = src;
    return b;
  };

  const analyse = async (b, step) => {
    const SR = 22050, HOP = 256, hs = HOP / SR, len = Math.ceil(b.duration * SR);
    const oc = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(4, len, SR);
    const src = oc.createBufferSource(), mono = oc.createGain(), mg = oc.createChannelMerger(4);
    mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
    src.buffer = b;
    src.connect(mono);
    [['lowpass', 110, 0.7], ['bandpass', 420, 0.9], ['bandpass', 1800, 0.9], ['highpass', 6500, 0.7]].forEach(([type, f, q], i) => {
      const fl = oc.createBiquadFilter();
      fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      mono.connect(fl);
      fl.connect(mg, 0, i);
    });
    mg.connect(oc.destination);
    src.start(0);
    const out = await oc.startRendering();
    await step(1);
    const F = Math.floor(len / HOP), env = [], nov = [];
    for (let i = 0; i < 4; i++) {
      const x = out.getChannelData(i), e = new Float32Array(F), c = new Float32Array(F), n = new Float32Array(F);
      for (let f = 0; f < F; f++) {
        let s = 0;
        for (let j = f * HOP, z = j + HOP; j < z; j++) s += x[j] * x[j];
        e[f] = Math.sqrt(s / HOP);
        c[f] = Math.log1p(100 * e[f]);
      }
      for (let f = 3; f < F; f++) n[f] = Math.max(0, c[f] - Math.min(c[f - 1], c[f - 2], c[f - 3]));
      const q = quant(n, 0.95) || 1;
      for (let f = 0; f < F; f++) n[f] /= q;
      env.push(e); nov.push(n);
    }
    const N = new Float32Array(F), M = new Float32Array(F);
    let mean = 0, sd = 0;
    for (let f = 0; f < F; f++) { N[f] = nov[0][f] + 0.8 * nov[1][f] + 0.9 * nov[2][f] + 0.5 * nov[3][f]; mean += N[f]; }
    mean /= F;
    for (let f = 0; f < F; f++) { M[f] = N[f] - mean; sd += M[f] * M[f]; }
    sd = Math.sqrt(sd / F) || 1;
    const lo = Math.floor(60 / 200 / hs), hi = Math.ceil(60 / 60 / hs), cor = new Float32Array(hi + 2);
    for (let l = lo - 1; l <= hi + 1; l++) { let s = 0; for (let f = 0; f + l < F; f++) s += M[f] * M[f + l]; cor[l] = s / Math.max(1, F - l); }
    let lag = lo, best = -Infinity;
    for (let l = lo; l <= hi; l++) { const w = Math.exp(-0.5 * (Math.log2(60 / (l * hs) / 120) / 0.9) ** 2); if (cor[l] * w > best) { best = cor[l] * w; lag = l; } }
    const d0 = cor[lag - 1] - 2 * cor[lag] + cor[lag + 1], p = lag + (d0 < 0 ? clamp(0.5 * (cor[lag - 1] - cor[lag + 1]) / d0, -0.5, 0.5) : 0);
    await step(2);
    const sg = Math.max(1, p / 32), gw = Math.ceil(sg * 3), G = [];
    for (let i = -gw; i <= gw; i++) G.push(Math.exp(-0.5 * (i / sg) ** 2));
    const Ls = new Float32Array(F);
    for (let f = 0; f < F; f++) { let s = 0; for (let i = -gw; i <= gw; i++) { const q = f + i; if (q >= 0 && q < F) s += G[i + gw] * N[q]; } Ls[f] = s / sd; }
    const w0 = Math.round(p / 2), w1 = Math.round(p * 2), tx = new Float32Array(w1 + 1);
    for (let o = w0; o <= w1; o++) { const d = Math.log(o / p); tx[o] = -100 * d * d; }
    const cs = new Float32Array(F), bk = new Int32Array(F).fill(-1);
    for (let f = 0; f < F; f++) {
      let bv = -Infinity, bi = -1;
      for (let o = w0; o <= w1; o++) { const q = f - o, v = (q >= 0 ? cs[q] : 0) + tx[o]; if (v > bv) { bv = v; bi = q; } }
      cs[f] = Ls[f] + bv;
      bk[f] = bi;
    }
    const tops = [];
    for (let f = 1; f < F - 1; f++) if (cs[f] > cs[f - 1] && cs[f] >= cs[f + 1]) tops.push(f);
    const vals = tops.map(f => cs[f]).sort((a, z) => a - z), med = vals[vals.length >> 1] || 0;
    let last = F - 1;
    for (let i = tops.length - 1; i >= 0; i--) if (cs[tops[i]] * 2 > med) { last = tops[i]; break; }
    const bf = [];
    for (let f = last; f >= 0; f = bk[f]) bf.push(f);
    bf.reverse();
    const avg = bf.reduce((a, f) => a + Ls[f], 0) / Math.max(1, bf.length);
    while (bf.length > 8 && Ls[bf[0]] < avg * 0.15) bf.shift();
    while (bf.length > 8 && Ls[bf[bf.length - 1]] < avg * 0.15) bf.pop();
    let bt = bf.map(f => { const a = Ls[f - 1] || 0, c = Ls[f + 1] || 0, d = a - 2 * Ls[f] + c; return (f + (d < 0 ? clamp(0.5 * (a - c) / d, -0.5, 0.5) : 0)) * hs; });
    const iv = [];
    for (let i = 1; i < bt.length; i++) iv.push(bt[i] - bt[i - 1]);
    iv.sort((a, z) => a - z);
    const per = iv.length ? iv[iv.length >> 1] : p * hs;
    if (!bt.length) bt = [0];
    while (bt[0] - per > 0) bt.unshift(bt[0] - per);
    while (bt[bt.length - 1] + per < b.duration) bt.push(bt[bt.length - 1] + per);
    const peaks = nov.map(n => {
      const ps = new Float64Array(F + 1), res = [];
      for (let f = 0; f < F; f++) ps[f + 1] = ps[f] + n[f];
      for (let f = 3; f < F - 3; f++) {
        const v = n[f];
        if (v < 0.12 || v < n[f - 1] || v < n[f - 2] || v < n[f - 3] || v <= n[f + 1] || v <= n[f + 2] || v <= n[f + 3]) continue;
        const a = Math.max(0, f - 35), z = Math.min(F, f + 36);
        if (v > (ps[z] - ps[a]) / (z - a) * 1.5 + 0.06) res.push([f * hs, v, f]);
      }
      return res;
    });
    await step(3);
    return { dur: b.duration, hs, beats: bt, bpm: 60 / per, peaks, env };
  };

  const build = (ft, lv) => {
    const { beats, peaks, env, hs, bpm } = ft, per = 60 / bpm, slots = [];
    for (let i = 0; i + 1 < beats.length; i++) for (let q = 0; q < 4; q += lv.grid) slots.push({ t: beats[i] + (beats[i + 1] - beats[i]) * q / 4, q, i, v: [0, 0, 0, 0], f: [0, 0, 0, 0] });
    const ptr = [0, 0, 0, 0];
    for (const s of slots) for (let b = 0; b < 4; b++) {
      const P = peaks[b];
      while (ptr[b] < P.length && P[ptr[b]][0] < s.t - 0.035) ptr[b]++;
      for (let j = ptr[b]; j < P.length && P[j][0] <= s.t + 0.035; j++) if (P[j][1] > s.v[b]) { s.v[b] = P[j][1]; s.f[b] = P[j][2]; }
    }
    for (const s of slots) {
      s.o = [0, 1, 2, 3].sort((a, z) => s.v[z] * BW[z] - s.v[a] * BW[a]);
      const m = s.v[s.o[0]] * BW[s.o[0]];
      s.sal = m > 0 ? m + MB[s.q] : 0;
    }
    const live = slots.filter(s => s.sal >= 0.35);
    if (!live.length) return { notes: [], bpm, beats, holds: 0 };
    const target = Math.round(lv.rate * Math.max(10, live[live.length - 1].t - live[0].t));
    const order = slots.map((s, i) => i).filter(i => slots[i].sal >= 0.35).sort((a, z) => slots[z].sal - slots[a].sal);
    const on = new Uint8Array(slots.length);
    let count = 0;
    for (const i of order) {
      if (count >= target) break;
      const t = slots[i].t;
      let ok = true;
      for (let j = i - 1; ok && j >= 0 && t - slots[j].t < lv.gap; j--) if (on[j]) ok = false;
      for (let j = i + 1; ok && j < slots.length && slots[j].t - t < lv.gap; j++) if (on[j]) ok = false;
      if (ok) { on[i] = 1; count++; }
    }
    const notes = [], side = l => l === 0 ? 1 : l === 3 ? 2 : l;
    let prev = null, run = 0, chords = 0;
    slots.forEach((s, i) => {
      if (!on[i]) return;
      let lane = s.o[0];
      const alt = s.v[s.o[1]] > 0 && s.o[1] !== lane ? s.o[1] : lane === 0 ? 1 : lane === 3 ? 2 : lane + (s.i % 2 ? 1 : -1);
      if (prev && lane === prev.lane && (s.t - prev.t < 0.3 || run >= 2)) lane = alt;
      run = prev && lane === prev.lane ? run + 1 : 0;
      const n = { t: s.t, lane, band: s.o[0], f: s.f[s.o[0]], end: 0, alt: alt !== lane ? alt : side(lane) !== lane ? side(lane) : lane + 1 };
      notes.push(n);
      prev = n;
      if (lv.chords && s.q === 0 && chords < count * 0.12) {
        const b2 = s.o[1], w2 = s.v[b2] * BW[b2];
        if (b2 !== lane && w2 >= 0.6 && w2 >= 0.85 * s.v[s.o[0]] * BW[s.o[0]]) { notes.push({ t: s.t, lane: b2, band: b2, f: s.f[b2], end: 0, chord: true }); n.paired = true; chords++; }
      }
    });
    const cnt = [0, 0, 0, 0], cap = Math.ceil(notes.length * 0.36);
    notes.forEach(n => cnt[n.lane]++);
    let flip = 0;
    for (const n of notes) {
      if (n.chord || n.paired || cnt[n.lane] <= cap) continue;
      if (flip++ % 2 && n.alt !== n.lane && cnt[n.alt] < cap) { cnt[n.lane]--; cnt[n.alt]++; n.lane = n.alt; }
    }
    notes.sort((a, z) => a.t - z.t || a.lane - z.lane);
    const lastT = [-9, -9, -9, -9];
    notes.forEach((n, i) => {
      if (!n.chord && !n.paired && n.t - lastT[n.lane] < 0.18) {
        const busy = l => notes.some((m, j) => j !== i && Math.abs(m.t - n.t) < 0.001 && m.lane === l);
        const free = [0, 1, 2, 3].filter(l => n.t - lastT[l] >= 0.18 && !busy(l)).sort((a, z) => Math.abs(a - n.lane) - Math.abs(z - n.lane));
        if (free.length) n.lane = free[0];
      }
      lastT[n.lane] = n.t;
    });
    if (lv.holds) {
      let holds = 0;
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        if (n.chord || n.paired || (n.band !== 1 && n.band !== 2) || holds >= notes.length * 0.15) continue;
        let limit = Infinity;
        for (let j = i + 1; j < notes.length; j++) if (notes[j].t > n.t + 0.001 && (!lv.chords || notes[j].lane === n.lane)) { limit = notes[j].t; break; }
        if (limit === Infinity) limit = ft.dur;
        limit -= per * 0.5;
        if (limit - n.t < per * 0.9) continue;
        const e = env[n.band], f0 = n.f, peak = Math.max(e[f0] || 0, e[f0 + 1] || 0, e[f0 + 2] || 0);
        let f = f0 + 2;
        while (f < e.length && e[f] > peak * 0.5) f++;
        const sus = (f - f0) * hs;
        if (sus < per * 0.9) continue;
        const end = n.t + Math.max(per, Math.round(Math.min(sus, limit - n.t, per * 4) / (per / 2)) * per / 2);
        if (end > limit + 0.01) continue;
        n.end = end;
        holds++;
      }
    }
    const list = notes.map((n, i) => ({ t: n.t, lane: n.lane, end: n.end, s: i }));
    return { notes: list, bpm, beats, holds: list.filter(n => n.end).length };
  };

  const peaksOf = (b, w) => {
    const x = b.getChannelData(0), st = Math.max(1, Math.floor(x.length / w)), out = new Float32Array(w);
    for (let i = 0; i < w; i++) {
      let m = 0;
      for (let j = i * st, z = Math.min(x.length, j + st); j < z; j += 32) { const v = x[j] < 0 ? -x[j] : x[j]; if (v > m) m = v; }
      out[i] = m;
    }
    return out;
  };
  const paint = (cv, pk, ch, dur, prog) => {
    const g = cv.getContext('2d'), w = cv.width, h = cv.height;
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(43,29,20,.2)';
    for (let i = 0; i < w; i++) { const y = Math.max(1, pk[i] * h * 0.46); g.fillRect(i, h / 2 - y, 1, y * 2); }
    if (!ch) return;
    const cut = w * prog;
    g.fillStyle = 'rgba(255,180,63,.3)';
    g.fillRect(0, 0, cut, h);
    for (const n of ch.notes) {
      const x = n.t / dur * w;
      if (x > cut) break;
      g.fillStyle = DOT[n.lane];
      g.fillRect(x - 1, (n.lane + 0.5) / 4 * h - 2, n.end ? Math.max(3, (n.end - n.t) / dur * w) : 3, 4);
    }
  };

  const layout = () => {
    const W = k.W, H = k.H, top = k.top + 26, w = Math.min(W - 24, 460), lw = w / 4, hy = H - Math.max(92, H * 0.15);
    return { W, H, top, w, lw, x0: (W - w) / 2, hy, sz: Math.min(lw * 0.8, 84), sp: (hy - top) / (S.lv ? S.lv.travel : 1.4) };
  };
  const laneX = l => S.lay.x0 + (l + 0.5) * S.lay.lw;
  const beatAt = v => {
    const b = S.ch.beats;
    if (!b.length || v < b[0]) return null;
    let lo = 0, hi = b.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (b[m] <= v) lo = m; else hi = m - 1; }
    const nx = b[lo + 1] || b[lo] + S.per;
    return { i: lo, frac: clamp((v - b[lo]) / (nx - b[lo]), 0, 1) };
  };
  const scoreNow = () => Math.round(S.lv.factor * (90000 * S.got / S.total + 10000 * S.best / S.total));
  const rescore = () => { const s = scoreNow(); if (s !== S.sc) { S.sc = s; k.score(s); } };

  const hitNote = (m, g) => {
    m.j = g;
    S.cnt[g]++; S.got += VAL[g]; S.combo++; S.best = Math.max(S.best, S.combo); S.cpop = 1;
    S.meter = Math.min(1, S.meter + [0.025, 0.015, 0.006][g]);
    const x = laneX(m.lane), y = S.lay.hy;
    S.fx.push({ x, y, at: performance.now(), g });
    if (!still) burst(x, y - 6, g ? 5 : 9, BREAD, 0.7);
    pop(x, y - S.lay.sz * 0.75, WORD[g], TINT[g]);
    if (m.end) S.hold[m.lane] = m;
    rescore();
  };
  const miss = m => {
    m.j = 3;
    S.cnt[3]++;
    if (m.end) { m.tj = 3; S.cnt[3]++; }
    S.combo = 0;
    if (S.lv.fail) S.meter -= S.lv.id === 'svaer' ? 0.11 : 0.09;
    pop(laneX(m.lane), S.lay.hy - S.lay.sz * 0.75, 'Øv', '#6B5A4C');
    rescore();
  };
  const press = (lane, ts) => {
    if (!S || S.phase !== 'play' || S.paused || S.resume) return false;
    S.down[lane]++; S.squash[lane] = 1; S.glow[lane] = 1;
    const t = S.vis + (ts - S.vt) / 1000, w = WIN.map(x => x * S.lv.win), arr = S.lanes[lane];
    for (let i = S.next[lane]; i < arr.length; i++) {
      const m = arr[i];
      if (m.j !== undefined) continue;
      const d = t - m.t;
      if (d < -w[2]) break;
      if (d > w[2]) continue;
      hitNote(m, Math.abs(d) <= w[0] ? 0 : Math.abs(d) <= w[1] ? 1 : 2);
      return true;
    }
    S.combo = 0;
    if (S.lv.fail) S.meter = Math.max(0, S.meter - 0.02);
    return true;
  };
  const release = lane => { if (S && S.down) S.down[lane] = Math.max(0, S.down[lane] - 1); };

  const onKey = e => {
    if (!S || e.ctrlKey || e.metaKey || e.altKey) return;
    const lane = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (S.phase === 'cal' && (lane !== undefined || e.key === ' ')) {
      e.preventDefault();
      if (!e.repeat && !S.paused) tapCal(e.timeStamp || performance.now());
      return;
    }
    if (lane === undefined || S.phase !== 'play') return;
    e.preventDefault();
    if (e.repeat || S.keys.has(e.code)) return;
    if (press(lane, e.timeStamp || performance.now())) S.keys.set(e.code, lane);
  };
  const onUp = e => {
    if (!S) return;
    const lane = S.keys.get(e.code);
    if (lane === undefined) return;
    S.keys.delete(e.code);
    release(lane);
  };

  const pick = () => {
    unbus();
    S.phase = 'pick';
    const list = songs(), wrap = el('div', 'ry'), card = el('div', 'card');
    card.append(el('h2', '', 'Bolle-rytme'));
    if (!list.length) { card.append(el('p', 'ry-sub', 'Der er ingen sange endnu.')); wrap.append(card); show(wrap); return; }
    const sel = { song: Math.max(0, list.findIndex(s => s.slug === store.get('bmo-rytme-sang'))), lv: Math.max(0, LV.findIndex(l => l.id === (store.get('bmo-rytme-niveau') || 'normal'))) };
    const box = el('div', 'ry-songs'), lvBox = el('div', 'ry-lv'), go = btn('btn play', 'Spil'), cal = btn('ry-link', 'Juster timing');
    box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', 'Sang');
    lvBox.setAttribute('role', 'radiogroup'); lvBox.setAttribute('aria-label', 'Sværhedsgrad');
    const rows = list.map((s, i) => {
      const b = btn('ry-song');
      b.setAttribute('role', 'radio');
      b.append(el('b', '', s.title), el('span', '', s.len), el('small'));
      b.addEventListener('click', () => { sel.song = i; mark(); });
      box.append(b);
      return b;
    });
    const lvs = LV.map((l, i) => {
      const b = btn('', l.name);
      b.setAttribute('role', 'radio');
      b.addEventListener('click', () => { sel.lv = i; mark(); });
      lvBox.append(b);
      return b;
    });
    const mark = () => {
      rows.forEach((b, i) => {
        b.setAttribute('aria-checked', String(i === sel.song));
        const best = +store.get(recKey(list[i], LV[sel.lv])) || 0;
        b.querySelector('small').textContent = best ? `Rekord ${fmt(best)}` : 'Ikke spillet endnu';
      });
      lvs.forEach((b, i) => b.setAttribute('aria-checked', String(i === sel.lv)));
    };
    mark();
    go.addEventListener('click', () => {
      store.set('bmo-rytme-sang', list[sel.song].slug);
      store.set('bmo-rytme-niveau', LV[sel.lv].id);
      prep(list[sel.song], LV[sel.lv]);
    });
    cal.addEventListener('click', calibrate);
    card.append(el('p', 'ry-sub', 'Vælg en sang'), box, el('p', 'ry-label', 'Sværhedsgrad'), lvBox, go,
      el('p', 'ry-tip', fine ? 'Brug D, F, J og K eller piletasterne. Hold tasten nede på osten.' : 'Tryk på banerne, når bollerne rammer tallerkenerne. Hold fingeren nede på osten.'), cal);
    wrap.append(card);
    show(wrap);
    if (fine) go.focus({ preventScroll: true });
  };

  const prep = async (song, lv) => {
    const a = audio(), me = S, wrap = el('div', 'ry'), card = el('div', 'card'), cv = el('canvas', 'ry-wave'), msg = el('p', 'ry-step', 'Henter sangen'), chips = el('div', 'ry-chips');
    S.phase = 'load';
    card.append(el('h2', '', song.title), cv, msg, chips);
    wrap.append(card);
    show(wrap);
    const say = async t => { if (S === me) msg.textContent = t; await nap(20); };
    const oops = t => {
      msg.textContent = t;
      const b = btn('btn alt', 'Tilbage');
      b.addEventListener('click', pick);
      card.append(b);
    };
    if (!a) return oops('Din browser kan ikke spille lyd her.');
    try {
      const b = await load(song.src);
      if (S !== me) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.max(10, Math.round(cv.clientWidth * dpr));
      cv.height = Math.max(10, Math.round(cv.clientHeight * dpr));
      const pk = peaksOf(b, cv.width);
      paint(cv, pk, null, b.duration, 0);
      await say('Lytter til sangen');
      let ft = feats.get(song.src);
      if (!ft) {
        ft = await analyse(b, i => say(['', 'Finder takten', 'Følger takten', 'Bager bollerne'][i]));
        if (S !== me) return;
        feats.set(song.src, ft);
      }
      const key = `${song.src}|${lv.id}`;
      let ch = charts.get(key);
      if (!ch) { ch = build(ft, lv); charts.set(key, ch); }
      if (S !== me) return;
      if (!ch.notes.length) return oops('Der var ingen takt at finde i sangen.');
      msg.textContent = 'Klar!';
      chips.append(el('span', '', `${Math.round(ch.bpm)} BPM`), el('span', '', `${fmt(ch.notes.length)} boller`));
      for (let i = 1; i <= 24; i++) { paint(cv, pk, ch, b.duration, i / 24); await nap(28); if (S !== me) return; }
      await nap(800);
      while (S === me && S.paused) await nap(100);
      if (S !== me) return;
      begin(song, lv, ch);
    } catch (e) {
      if (S === me) oops('Sangen kunne ikke indlæses.');
    }
  };

  const begin = (song, lv, ch) => {
    hide();
    unbus();
    const per = 60 / ch.bpm, phi = ((ch.beats[0] % per) + per) % per, n = Math.max(4, Math.ceil((lv.travel + phi + 0.2) / per));
    const t0 = ac.currentTime + 0.35 + n * per - phi, g = ac.createGain(), src = ac.createBufferSource();
    src.buffer = buf;
    src.connect(g);
    g.connect(bus());
    src.start(t0);
    const counts = [];
    for (let j = n; j >= 1; j--) { click(t0 + phi - j * per, j % 4 === 0); if (j <= 4) counts.push({ t: phi - j * per, txt: String(j) }); }
    counts.push({ t: phi, txt: 'Kør!' });
    const notes = ch.notes.map(m => ({ t: m.t, lane: m.lane, end: m.end, s: m.s })), lanes = [[], [], [], []];
    notes.forEach(m => lanes[m.lane].push(m));
    const lastT = notes.reduce((a, m) => Math.max(a, m.end || m.t), 0);
    Object.assign(S, {
      phase: 'play', song, lv, ch, notes, lanes, next: [0, 0, 0, 0], hold: [null, null, null, null], t0, src, g, per, counts,
      lag: (+store.get('bmo-rytme-lag') || 0) / 1000, vis: phi - n * per - 0.35, vt: 0, since: 0, combo: 0, best: 0, cnt: [0, 0, 0, 0], got: 0,
      total: notes.length + notes.filter(m => m.end).length || 1, meter: 1, fx: [], cpop: 0, resume: 0, grace: -9,
      endT: Math.min(lastT + 1.6, buf.duration + 0.2), resultAt: 0, failed: false, from: 0, sc: -1
    });
    S.down = [0, 0, 0, 0]; S.squash = [0, 0, 0, 0]; S.glow = [0, 0, 0, 0];
    S.keys.clear(); S.ptr.clear();
    S.lay = layout();
    rescore();
  };

  const stopSong = () => { if (S.src) { try { S.src.stop(); } catch (e) {} S.src = null; } };
  const end = () => {
    S.phase = 'end';
    S.resultAt = performance.now() + 1400;
    const t = ac.currentTime;
    S.g.gain.setValueAtTime(S.g.gain.value, t);
    S.g.gain.linearRampToValueAtTime(0, t + 1.3);
  };
  const fail = () => {
    S.phase = 'end';
    S.failed = true;
    S.resultAt = performance.now() + 1900;
    const t = ac.currentTime;
    S.src.playbackRate.setValueAtTime(1, t);
    S.src.playbackRate.linearRampToValueAtTime(0.25, t + 1.4);
    S.g.gain.setValueAtTime(S.g.gain.value, t);
    S.g.gain.linearRampToValueAtTime(0, t + 1.5);
    for (let l = 0; l < 4; l++) if (S.hold[l]) { S.hold[l].broken = true; S.hold[l] = null; }
  };

  const finish = () => {
    stopSong();
    S.phase = 'result';
    const sc = scoreNow(), acc = S.got / S.total, misses = S.cnt[3];
    let r = clamp(Math.round(acc * 10), 1, 10);
    if (r === 10 && misses) r = 9;
    S.sc = sc;
    k.score(sc);
    const rk = recKey(S.song, S.lv), rec = sc > (+store.get(rk) || 0);
    if (rec) store.set(rk, sc);
    const wrap = el('div', 'ry'), card = el('div', 'card'), rate = el('p', 'ry-rate', String(r)), dl = el('dl', 'ry-stats'), go = btn('btn play', 'Videre');
    rate.append(el('small', '', ' ud af 10'));
    card.append(rate, el('h2', '', S.song.title), el('p', 'ry-sub', S.failed ? `${S.lv.name}. Bollen brændte på.` : S.lv.name));
    [['Perfekt', S.cnt[0]], ['God', S.cnt[1]], ['OK', S.cnt[2]], ['Øv', S.cnt[3]], ['Flest i træk', S.best], ['Præcision', `${Math.round(acc * 100)} %`]].forEach(([a, b]) => {
      const d = el('div');
      d.append(el('dt', '', a), el('dd', '', typeof b === 'number' ? fmt(b) : b));
      dl.append(d);
    });
    card.append(dl);
    const note = r === 10 ? 'Ti ud af ti!' : !misses && !S.failed ? 'Ingen fejl!' : rec ? 'Ny rekord på sangen!' : '';
    if (note) card.append(el('p', 'ry-note', note));
    go.addEventListener('click', () => { hide(); k.end(); });
    card.append(go);
    wrap.append(card);
    show(wrap);
    if (fine) go.focus({ preventScroll: true });
  };

  const tapCal = ts => {
    const c = S.cal;
    if (!c || c.done) return;
    const now = performance.now(), base = clock(now), at = (base === null ? ac.currentTime : base) + (ts - now) / 1000;
    let d = Infinity;
    for (const x of c.clicks) if (Math.abs(at - x) < Math.abs(d)) d = at - x;
    if (Math.abs(d) > 0.25) return;
    c.taps.push(d);
    const n = Math.max(0, c.taps.length - 2), ui = S.calUI;
    ui.msg.textContent = `${Math.min(n, 12)} af 12`;
    if (n < 12) return;
    c.done = true;
    const v = c.taps.slice(2).sort((a, z) => a - z), med = v[v.length >> 1], mad = v.map(x => Math.abs(x - med)).sort((a, z) => a - z)[v.length >> 1];
    if (mad > 0.045) { ui.msg.textContent = 'Lidt ujævnt. Prøv igen.'; return; }
    c.lag = Math.round(med * 1000);
    ui.msg.textContent = Math.abs(c.lag) < 10 ? 'Din timing passer.' : `Din forsinkelse: ${c.lag} ms`;
    ui.save.disabled = false;
  };
  const calTick = now => {
    const c = S.cal;
    if (!c) return;
    const base = clock(now), at = base === null ? ac.currentTime : base;
    while (c.vi < c.clicks.length && c.clicks[c.vi] <= at) {
      c.vi++;
      const p = S.calUI.pad;
      p.classList.add('beat');
      clearTimeout(c.bt);
      c.bt = setTimeout(() => p.classList.remove('beat'), 90);
    }
    if (c.vi >= c.clicks.length && !c.done) { c.done = true; S.calUI.msg.textContent = 'Klikket stoppede. Prøv igen.'; }
  };
  const calibrate = () => {
    const a = audio();
    if (!a) return;
    unbus();
    S.phase = 'cal';
    S.since = 0;
    const wrap = el('div', 'ry'), card = el('div', 'card'), pad = btn('ry-pad'), img = el('img'), msg = el('p', 'ry-step'), row = el('div', 'ry-row');
    const save = btn('btn play', 'Gem'), redo = btn('btn alt', 'Prøv igen'), back = btn('ry-link', 'Tilbage');
    img.src = 'assets/bun-1.svg';
    img.alt = '';
    pad.append(img, el('span', '', 'Tryk her'));
    card.append(el('h2', '', 'Juster timing'), el('p', 'ry-sub', `Tryk i takt med klikket. Nu: ${+store.get('bmo-rytme-lag') || 0} ms.`), pad, msg, row, back);
    row.append(redo, save);
    const restart = () => {
      unbus();
      if (S.cal) clearTimeout(S.cal.bt);
      const t = a.currentTime + 0.8;
      S.cal = { clicks: [], taps: [], vi: 0, lag: 0, done: false, bt: 0 };
      for (let j = 0; j < 32; j++) { S.cal.clicks.push(t + j * 0.6); click(t + j * 0.6, j % 4 === 0); }
      save.disabled = true;
      msg.textContent = '0 af 12';
    };
    pad.addEventListener('pointerdown', e => { e.preventDefault(); tapCal(e.timeStamp || performance.now()); });
    redo.addEventListener('click', restart);
    save.addEventListener('click', () => { store.set('bmo-rytme-lag', String(S.cal.lag)); S.cal = null; pick(); });
    back.addEventListener('click', () => { if (S.cal) clearTimeout(S.cal.bt); S.cal = null; pick(); });
    S.calUI = { pad, msg, save, restart };
    wrap.append(card);
    show(wrap);
    restart();
    if (fine) pad.focus({ preventScroll: true });
  };

  const ribbon = (m, x, y, yt, L) => {
    const held = S.hold[m.lane] === m, y0 = held ? L.hy : y, top = Math.max(yt, L.top - 10);
    if (m.tj === 0 || y0 <= top) return;
    const wd = L.sz * 0.34;
    ctx.save();
    ctx.globalAlpha = m.broken || m.j === 3 ? 0.35 : 1;
    ctx.beginPath();
    ctx.roundRect(x - wd / 2, top, wd, y0 - top, wd / 2);
    ctx.fillStyle = held ? '#FFD54A' : '#FFE07A';
    ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = 'rgba(201,138,0,.45)';
    let i = 0;
    for (let yy = y - 22; yy > top + 8; yy -= 26, i++) {
      if (yy > y0 - 8) continue;
      ctx.beginPath();
      ctx.ellipse(x + (i % 2 ? -wd * 0.16 : wd * 0.14), yy, wd * 0.15, wd * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  const big = (txt, a, size) => {
    const L = S.lay, s = 1.25 - 0.25 * a;
    ctx.save();
    ctx.translate(L.W / 2, L.top + (L.hy - L.top) * 0.42);
    ctx.scale(s, s);
    ctx.globalAlpha = clamp(1 - a * 0.85, 0, 1);
    ctx.font = `400 ${size}px "Caveat Brush", cursive`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = 8; ctx.strokeStyle = '#FFF9EE'; ctx.strokeText(txt, 0, 0);
    ctx.fillStyle = '#E0501D'; ctx.fillText(txt, 0, 0);
    ctx.restore();
  };

  const draw = () => {
    const L = S.lay = layout(), live = S.phase === 'play' || S.phase === 'end', v = S.vis, Y = t => L.hy - (t - v) * L.sp, now = performance.now();
    const beat = live && S.ch ? beatAt(v) : null, pulse = beat && !still ? (1 - beat.frac) ** 3 : 0;
    ctx.save();
    ctx.globalAlpha = live ? 1 : 0.28;
    ctx.beginPath();
    ctx.roundRect(L.x0, L.top, L.w, L.H - L.top + 30, 18);
    ctx.fillStyle = 'rgba(255,249,238,.92)';
    ctx.fill();
    if (live && S.combo >= 50 && beat && !still) { ctx.globalAlpha = 0.12; ctx.fillStyle = DISCO[beat.i % DISCO.length]; ctx.fill(); ctx.globalAlpha = 1; }
    ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
    ctx.save();
    ctx.clip();
    if (live) {
      ctx.lineWidth = 1.5;
      for (let i = beat ? beat.i : 0; i < S.ch.beats.length; i++) {
        const y = Y(S.ch.beats[i]);
        if (y < L.top) break;
        if (y > L.H) continue;
        ctx.strokeStyle = i % 4 ? 'rgba(43,29,20,.07)' : 'rgba(43,29,20,.16)';
        ctx.beginPath(); ctx.moveTo(L.x0, y); ctx.lineTo(L.x0 + L.w, y); ctx.stroke();
      }
    }
    ctx.setLineDash([6, 10]); ctx.strokeStyle = 'rgba(43,29,20,.18)'; ctx.lineWidth = 1.5;
    for (let i = 1; i < 4; i++) { const x = L.x0 + i * L.lw; ctx.beginPath(); ctx.moveTo(x, L.top); ctx.lineTo(x, L.H); ctx.stroke(); }
    ctx.setLineDash([]);
    for (let i = 0; i < 4; i++) {
      const gl = Math.max(S.glow[i], S.down[i] ? 0.6 : 0);
      if (!gl) continue;
      const gr = ctx.createLinearGradient(0, L.hy, 0, L.hy - 220);
      gr.addColorStop(0, `rgba(255,180,63,${(0.45 * gl).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(255,180,63,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(L.x0 + i * L.lw, L.hy - 220, L.lw, 260);
    }
    for (let i = 0; i < 4; i++) {
      const x = L.x0 + (i + 0.5) * L.lw, rx = L.lw * 0.4 * (1 + 0.05 * pulse), ry = rx * 0.3, sq = S.squash[i];
      ctx.save();
      ctx.translate(x, L.hy);
      ctx.scale(1 + 0.08 * sq, 1 - 0.25 * sq);
      ctx.lineWidth = 2.2; ctx.strokeStyle = INK;
      ctx.beginPath(); ctx.ellipse(0, ry * 0.4, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = '#E3D6BD'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = S.down[i] ? '#FFE7A0' : '#FFF9EE'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.62, ry * 0.56, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(43,29,20,.06)'; ctx.fill();
      ctx.restore();
      if (fine) {
        ctx.fillStyle = '#6B5A4C'; ctx.font = '700 13px "DM Sans", system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(LABEL[i], x, L.hy + ry + 24);
      }
    }
    if (live) {
      const top = m => Y(Math.max(m.t, m.end || 0));
      while (S.from < S.notes.length && S.notes[S.from].j !== undefined && S.hold[S.notes[S.from].lane] !== S.notes[S.from] && top(S.notes[S.from]) > L.H + L.sz) S.from++;
      const set = S.combo >= 50 && golden.length ? golden : sprites;
      for (let i = S.from; i < S.notes.length; i++) {
        const m = S.notes[i], y = Y(m.t);
        if (y < L.top - L.sz) break;
        const x = laneX(m.lane);
        if (m.end) ribbon(m, x, y, Y(m.end), L);
        if (m.j === undefined) drawBun({ s: set[m.s % set.length], x, y, r: 0, f: m.s % 2 ? 1 : -1, w: L.sz }, 1, 1);
        else if (m.j === 3 && y < L.H + L.sz) drawBun({ s: burnt[m.s % burnt.length], x, y, r: (y - L.hy) * 0.004, f: 1, w: L.sz }, 1, clamp(1 - (y - L.hy) / 160, 0, 1));
        else if (S.hold[m.lane] === m) drawBun({ s: sprites[m.s % sprites.length], x, y: L.hy, r: still ? 0 : Math.sin(now / 60) * 0.06, f: 1, w: L.sz * 0.9 }, 1, 1);
      }
      for (const f of S.fx) {
        const a = (now - f.at) / 320;
        ctx.globalAlpha = clamp(1 - a, 0, 1);
        ctx.fillStyle = f.g ? '#FFF1B8' : '#FFE07A';
        ctx.beginPath(); ctx.ellipse(f.x, f.y, L.sz * (0.35 + a * 0.6), L.sz * (0.16 + a * 0.25), 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (live) {
      const prog = clamp(v / S.endT, 0, 1), y = L.top - 9;
      ctx.lineCap = 'round';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(43,29,20,.14)';
      ctx.beginPath(); ctx.moveTo(L.x0 + 12, y); ctx.lineTo(L.x0 + L.w - 12, y); ctx.stroke();
      if (prog > 0) { ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(L.x0 + 12, y); ctx.lineTo(L.x0 + 12 + (L.w - 24) * prog, y); ctx.stroke(); }
      if (S.lv.fail) {
        const m = clamp(S.meter, 0, 1), my = L.top - 21;
        ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(43,29,20,.12)';
        ctx.beginPath(); ctx.moveTo(L.x0 + 12, my); ctx.lineTo(L.x0 + L.w - 12, my); ctx.stroke();
        if (m > 0) {
          ctx.strokeStyle = m > 0.5 ? '#FFB43F' : m > 0.25 ? '#FF632C' : '#E0501D';
          if (m <= 0.25 && !still) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now / 160);
          ctx.beginPath(); ctx.moveTo(L.x0 + 12, my); ctx.lineTo(L.x0 + 12 + (L.w - 24) * m, my); ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      if (S.combo >= 5) {
        const s = 1 + 0.22 * S.cpop;
        ctx.save();
        ctx.translate(L.W / 2, L.top + (L.hy - L.top) * 0.28);
        ctx.scale(s, s);
        ctx.textAlign = 'center'; ctx.lineJoin = 'round';
        ctx.globalAlpha = 0.88;
        ctx.font = `400 ${L.W < 600 ? 56 : 72}px "Caveat Brush", cursive`;
        ctx.lineWidth = 6; ctx.strokeStyle = '#FFF9EE'; ctx.strokeText(String(S.combo), 0, 0);
        ctx.fillStyle = S.combo >= 50 && beat && !still ? DISCO[beat.i % DISCO.length] : INK;
        ctx.fillText(String(S.combo), 0, 0);
        ctx.font = '700 15px "DM Sans", system-ui, sans-serif';
        ctx.lineWidth = 4; ctx.strokeText('i træk', 0, 24);
        ctx.fillStyle = '#6B5A4C'; ctx.fillText('i træk', 0, 24);
        ctx.restore();
      }
      let cn = null;
      for (const c of S.counts) if (v >= c.t - 0.02 && v < c.t + S.per * 0.9) cn = c;
      if (cn && !S.resume) big(cn.txt, clamp((v - cn.t) / (S.per * 0.9), 0, 1), 110);
      if (S.resume) { const left = S.resume - now; big(String(Math.max(1, Math.ceil(left / 400))), 1 - (left % 400) / 400, 110); }
      if (S.failed) big('Bollen brændte på!', 0.2, Math.min(46, L.W / 9));
    }
    ctx.restore();
  };

  return {
    start() {
      if (!css) { css = el('style'); css.textContent = CSS; document.head.append(css); }
      if (k.quiet) k.quiet();
      S = { phase: 'pick', keys: new Map(), ptr: new Map(), down: [0, 0, 0, 0], squash: [0, 0, 0, 0], glow: [0, 0, 0, 0], paused: false, out: null, notes: [], since: 0, vis: 0, vt: 0, combo: 0 };
      S.lay = layout();
      addEventListener('keydown', onKey);
      addEventListener('keyup', onUp);
      pick();
    },
    stop() {
      if (!S) return;
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onUp);
      stopSong();
      if (S.cal) clearTimeout(S.cal.bt);
      unbus();
      S = null;
      hide();
      if (ac && ac.state === 'running') ac.suspend();
      if (navigator.audioSession) try { navigator.audioSession.type = 'auto'; } catch (e) {}
    },
    pause(on) {
      if (!S) return;
      S.paused = on;
      if (on) {
        S.down = [0, 0, 0, 0]; S.keys.clear(); S.ptr.clear(); S.resume = 0;
        if (ac && ac.state === 'running' && (S.phase === 'play' || S.phase === 'end' || S.phase === 'cal')) ac.suspend();
      } else if (S.phase === 'play' || S.phase === 'end') S.resume = performance.now() + 1200;
      else if (S.phase === 'cal' && ac) { ac.resume(); S.calUI.restart(); }
    },
    update() {
      if (!S) return;
      const now = performance.now();
      if (S.phase === 'cal') return calTick(now);
      if (S.phase !== 'play' && S.phase !== 'end') return;
      if (S.resume) {
        if (now < S.resume) return;
        S.resume = 0;
        S.since = now;
        ac.resume();
        S.grace = S.vis + 0.35;
      }
      tick(now);
      for (let i = 0; i < 4; i++) { S.squash[i] = Math.max(0, S.squash[i] - 0.12); S.glow[i] = Math.max(0, S.glow[i] - 0.06); }
      S.cpop = Math.max(0, S.cpop - 0.08);
      S.fx = S.fx.filter(f => now - f.at < 320);
      if (S.phase === 'end') { if (now >= S.resultAt) finish(); return; }
      const w2 = WIN[2] * S.lv.win;
      for (let l = 0; l < 4; l++) {
        const arr = S.lanes[l];
        while (S.next[l] < arr.length) {
          const m = arr[S.next[l]];
          if (m.j !== undefined) { S.next[l]++; continue; }
          if (S.vis - m.t > w2) { miss(m); S.next[l]++; continue; }
          break;
        }
        const h = S.hold[l];
        if (!h) continue;
        if (S.vis >= h.end || (!S.down[l] && S.vis >= h.end - 0.12)) {
          h.tj = 0; S.hold[l] = null;
          S.cnt[0]++; S.got += 1; S.combo++; S.best = Math.max(S.best, S.combo); S.cpop = 1;
          S.meter = Math.min(1, S.meter + 0.02);
          if (!still) burst(laneX(l), S.lay.hy - 8, 10, CHEESE, 0.9);
          rescore();
        } else if (!S.down[l] && S.vis > S.grace) {
          h.tj = 3; h.broken = true; S.hold[l] = null;
          S.cnt[3]++; S.combo = 0;
          if (S.lv.fail) S.meter -= 0.05;
          rescore();
        }
      }
      if (S.lv.fail && S.meter <= 0) return fail();
      if (S.vis >= S.endT) end();
    },
    draw() { if (S) draw(); },
    down(e) {
      if (!S || S.phase !== 'play') return;
      const L = S.lay, lane = clamp(Math.floor((e.clientX - L.x0) / L.lw), 0, 3);
      if (press(lane, e.timeStamp || performance.now())) S.ptr.set(e.pointerId, lane);
    },
    up(e) {
      if (!S) return;
      const lane = S.ptr.get(e.pointerId);
      if (lane === undefined) return;
      S.ptr.delete(e.pointerId);
      release(lane);
    }
  };
};
