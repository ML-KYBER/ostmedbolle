import { Map as Kort, Marker, addProtocol, setTrustedTypesPolicy } from './lib/maplibre-gl.mjs';
import { lag } from './stil.js?v=2';
import { steder, punkter, stationer } from './steder.js?v=5';

const WORKER = '/kort/lib/maplibre-gl-worker.mjs';
if (window.trustedTypes) {
  setTrustedTypesPolicy(trustedTypes.createPolicy('kort', {
    createScriptURL: (u) => {
      const x = new URL(u, location.href);
      if (x.origin === location.origin && x.pathname === WORKER) return x.href;
      throw new TypeError('Blokeret script: ' + u);
    },
    createHTML: () => { throw new TypeError('HTML er slået fra'); },
  }));
}

const arkiv = {};
const gunzip = async (b) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

const hent = async (url, a, n, signal) => {
  const r = await fetch(url, { headers: { Range: `bytes=${a}-${a + n - 1}` }, signal });
  if (r.status !== 206 && r.status !== 200) throw new Error(`${url}: ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer());
  return r.status === 200 && b.length > n ? b.subarray(a, a + n) : b;
};

const mappe = (b) => {
  let i = 0;
  const v = () => {
    let x = 0, s = 1, c;
    do { c = b[i++]; x += (c & 0x7f) * s; s *= 128; } while (c >= 0x80);
    return x;
  };
  const n = v(), id = [], run = [], len = [], off = [];
  let last = 0;
  for (let k = 0; k < n; k++) { last += v(); id.push(last); }
  for (let k = 0; k < n; k++) run.push(v());
  for (let k = 0; k < n; k++) len.push(v());
  for (let k = 0; k < n; k++) {
    const x = v();
    off.push(x === 0 && k > 0 ? off[k - 1] + len[k - 1] : x - 1);
  }
  return { id, run, len, off };
};

const aabn = (navn) => arkiv[navn] || (arkiv[navn] = (async () => {
  const url = `tiles/${navn}.pmtiles?v=1`;
  const b = await hent(url, 0, 16384);
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u = (o) => Number(d.getBigUint64(o, true));
  const rodOff = u(8), rodLen = u(16);
  return { url, blade: u(40), data: u(56), rod: mappe(await gunzip(b.subarray(rodOff, rodOff + rodLen))), cache: new Map() };
})());

const tileId = (z, x, y) => {
  let acc = ((4 ** z) - 1) / 3;
  for (let a = z - 1; a >= 0; a--) {
    const s = 2 ** a, rx = (x & s) ? 1 : 0, ry = (y & s) ? 1 : 0;
    acc += s * s * ((3 * rx) ^ ry);
    if (ry === 0) {
      if (rx === 1) { x = s - 1 - x; y = s - 1 - y; }
      [x, y] = [y, x];
    }
  }
  return acc;
};

const find = async (a, t, signal) => {
  let dir = a.rod;
  for (let depth = 0; depth < 4; depth++) {
    let lo = 0, hi = dir.id.length - 1;
    if (hi < 0 || t < dir.id[0]) return null;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (dir.id[m] <= t) lo = m; else hi = m - 1;
    }
    if (dir.run[lo] === 0) {
      const k = dir.off[lo];
      if (!a.cache.has(k)) a.cache.set(k, hent(a.url, a.blade + k, dir.len[lo], signal).then(gunzip).then(mappe));
      dir = await a.cache.get(k);
      continue;
    }
    return t < dir.id[lo] + dir.run[lo] ? [a.data + dir.off[lo], dir.len[lo]] : null;
  }
  return null;
};

addProtocol('pmt', async (params, abort) => {
  const [navn, z, x, y] = params.url.slice(6).split('/');
  const a = await aabn(navn);
  const hit = await find(a, tileId(+z, +x, +y), abort.signal);
  if (!hit) return { data: new Uint8Array(0) };
  return { data: await gunzip(await hent(a.url, hit[0], hit[1], abort.signal)) };
});

const root = document.documentElement;
const mork = () => root.classList.contains('dark');
const smal = matchMedia('(max-width: 40rem)');
const ro = matchMedia('(prefers-reduced-motion: reduce)');
const $ = (s) => document.querySelector(s);
const el = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
};

const bunImg = await Promise.all([1, 2, 3, 4, 5, 6].map(async (n) => {
  const i = new Image();
  i.src = `../assets/bun-${n}.svg`;
  await i.decode();
  return i;
}));
await document.fonts.load('700 13px "DM Sans"').catch(() => {});

const PR = 2;
const lærred = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w * PR; c.height = h * PR;
  const g = c.getContext('2d');
  g.scale(PR, PR);
  return [c, g];
};

const tegnPin = (b, s) => {
  const [c, g] = lærred(60, 54);
  g.save();
  g.shadowColor = 'rgba(43,29,20,.35)'; g.shadowOffsetY = 2.5; g.shadowBlur = 3;
  g.drawImage(bunImg[b - 1], 1, 17, 46, 32.6);
  g.restore();
  if (s) {
    g.font = '700 12px "DM Sans", sans-serif';
    const w = Math.max(28, g.measureText(s).width + 14);
    const x = 57 - w, y = 2;
    g.fillStyle = '#2B1D14';
    g.beginPath(); g.roundRect(x + 2, y + 2, w, 20, 10); g.fill();
    g.fillStyle = '#FF632C'; g.strokeStyle = '#2B1D14'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(x, y, w, 20, 10); g.fill(); g.stroke();
    g.fillStyle = '#2B1D14'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(s, x + w / 2, y + 10.5);
  }
  return g.getImageData(0, 0, c.width, c.height);
};

const tegnBunke = (n) => {
  const [c, g] = lærred(64, 56);
  g.save();
  g.shadowColor = 'rgba(43,29,20,.3)'; g.shadowOffsetY = 2; g.shadowBlur = 3;
  g.drawImage(bunImg[2], 1, 24, 38, 27);
  g.drawImage(bunImg[4], 23, 24, 38, 27);
  g.drawImage(bunImg[0], 10, 8, 42, 29.8);
  g.restore();
  const s = String(n);
  g.font = '700 13px "DM Sans", sans-serif';
  const w = Math.max(24, g.measureText(s).width + 14), x = 62 - w, y = 33;
  g.fillStyle = '#2B1D14';
  g.beginPath(); g.roundRect(x + 2, y + 2, w, 21, 10.5); g.fill();
  g.fillStyle = '#FFB43F'; g.strokeStyle = '#2B1D14'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(x, y, w, 21, 10.5); g.fill(); g.stroke();
  g.fillStyle = '#2B1D14'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(s, x + w / 2, y + 11);
  return g.getImageData(0, 0, c.width, c.height);
};

const TOG = 'M8 4h8a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM5 11h14M8.5 20.5 10 17M15.5 20.5 14 17';
const togSti = new Path2D(TOG);
const tegnStation = (kode) => {
  const valgt = kode.endsWith('!'), t = valgt ? kode.slice(0, -1) : kode;
  const r = 8, trin = 13;
  const [c, g] = lærred(2 * r + (t.length - 1) * trin + 4, 2 * r + 4);
  for (let k = 0; k < t.length; k++) {
    const x = 1 + r + k * trin, y = 1 + r;
    g.fillStyle = '#2B1D14';
    g.beginPath(); g.arc(x + 1.5, y + 1.5, r - 0.5, 0, 7); g.fill();
    g.fillStyle = valgt ? '#FFB43F' : '#FFF9EE'; g.strokeStyle = '#2B1D14'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(x, y, r - 0.8, 0, 7); g.fill(); g.stroke();
    if (t[k] === 'T') {
      g.save(); g.translate(x - 5.4, y - 5.5); g.scale(0.45, 0.45);
      g.lineWidth = 2.8; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(togSti);
      g.restore();
    } else {
      g.fillStyle = '#2B1D14'; g.font = '700 10px "DM Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(t[k], x, y + 0.6);
    }
  }
  return g.getImageData(0, 0, c.width, c.height);
};

const tilfaeldig = (frø) => () => (frø = (frø * 16807) % 2147483647) / 2147483647;
const rundt = (S, tegn) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) tegn(dx, dy); };
const tegnPapir = (nat) => {
  const S = 256, [c, g] = lærred(S, S), r = tilfaeldig(7);
  const blæk = nat ? '237,239,250' : '107,90,76';
  for (let k = 0; k < 7; k++) {
    const x = r() * S, y = r() * S, rad = 30 + r() * 50, a = (nat ? 0.012 : 0.022) * (0.5 + r());
    rundt(S, (dx, dy) => {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      gr.addColorStop(0, `rgba(${blæk},${a})`); gr.addColorStop(1, `rgba(${blæk},0)`);
      g.fillStyle = gr; g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    });
  }
  for (let k = 0; k < 2600; k++) {
    const x = r() * S, y = r() * S, w = 0.4 + r() * 0.8, a = (nat ? 0.025 : 0.04) + r() * (nat ? 0.035 : 0.06);
    g.fillStyle = `rgba(${blæk},${a})`;
    rundt(S, (dx, dy) => g.fillRect(x + dx, y + dy, w, w));
  }
  g.lineCap = 'round'; g.lineWidth = 0.45;
  for (let k = 0; k < 40; k++) {
    const x = r() * S, y = r() * S, v = r() * Math.PI, l = 4 + r() * 9, b = (r() - 0.5) * 4, a = (nat ? 0.04 : 0.07) * (0.6 + r() * 0.8);
    const ex = Math.cos(v) * l, ey = Math.sin(v) * l;
    g.strokeStyle = `rgba(${blæk},${a})`;
    rundt(S, (dx, dy) => {
      g.beginPath(); g.moveTo(x + dx, y + dy);
      g.quadraticCurveTo(x + dx + ex / 2 - ey * b / l, y + dy + ey / 2 + ex * b / l, x + dx + ex, y + dy + ey); g.stroke();
    });
  }
  return g.getImageData(0, 0, c.width, c.height);
};
const tegnSkrav = (nat) => {
  const S = 48, [c, g] = lærred(S, S), r = tilfaeldig(11);
  const blæk = nat ? '157,186,136' : '104,136,64';
  g.lineCap = 'round';
  for (let k = 0; k < S; k += 6) {
    let t = r() * 4;
    while (t < S) {
      const l = 7 + r() * 16, e = Math.min(S, t + l), a = (nat ? 0.13 : 0.26) + r() * (nat ? 0.1 : 0.14);
      g.strokeStyle = `rgba(${blæk},${a})`; g.lineWidth = 0.7 + r() * 0.35;
      rundt(S, (dx, dy) => { g.beginPath(); g.moveTo(t + dx, t + k + dy); g.lineTo(e + dx, e + k + dy); g.stroke(); });
      t = e + 1.5 + r() * 3;
    }
  }
  return g.getImageData(0, 0, c.width, c.height);
};

const ramme = (liste) => liste.reduce((b, p) => [[Math.min(b[0][0], p.lon), Math.min(b[0][1], p.lat)], [Math.max(b[1][0], p.lon), Math.max(b[1][1], p.lat)]], [[180, 90], [-180, -90]]);
const KBH = [[12.515, 55.655], [12.61, 55.715]];
const ALT = ramme(steder);
const pad = () => (smal.matches ? { top: 90, bottom: 110, left: 30, right: 30 } : { top: 110, bottom: 100, left: 60, right: 60 });

const kilde = (navn, min, max) => ({ type: 'vector', tiles: [`pmt://${navn}/{z}/{x}/{y}`], minzoom: min, maxzoom: max });
const PIN = ['concat', 'p', ['get', 'b'], ':', ['get', 's']];
const stPunkter = { type: 'FeatureCollection', features: stationer.map((s, j) => ({ type: 'Feature', id: j, geometry: { type: 'Point', coordinates: [s.lon, s.lat] }, properties: { j, t: s.typer, navn: s.navn } })) };
const stLag = (tema) => {
  const [c, c2, h] = tema === 'nat' ? ['#A3ABCF', '#EDEFFA', '#1B2440'] : ['#6B5A4C', '#2B1D14', '#F9F3E8'];
  const tekst = { 'text-font': ['Noto Sans Medium'], 'text-optional': true, 'text-max-width': 8 };
  return [
    { id: 'stationer', type: 'symbol', source: 'stationer', minzoom: 14, layout: { ...tekst, 'icon-image': ['concat', 't', ['get', 't']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.85, 17, 1.1], 'text-field': ['step', ['zoom'], '', 15, ['get', 'navn']], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.95] }, paint: { 'text-color': c, 'text-halo-color': h, 'text-halo-width': 1.4 } },
    { id: 'valgt-st', type: 'symbol', source: 'stationer', filter: ['==', ['get', 'j'], -1], layout: { ...tekst, 'icon-image': ['concat', 't', ['get', 't'], '!'], 'icon-size': 1.15, 'icon-allow-overlap': true, 'text-field': ['get', 'navn'], 'text-size': 12, 'text-variable-anchor': ['top', 'bottom', 'right', 'left'], 'text-radial-offset': 1.1 }, paint: { 'text-color': c2, 'text-halo-color': h, 'text-halo-width': 1.6 } },
  ];
};
const stil = (tema) => ({
  version: 8,
  glyphs: `${location.origin}/kort/fonts/{fontstack}/{range}.pbf`,
  sources: {
    verden: kilde('verden', 0, 5),
    region: kilde('region', 6, 10),
    detalje: kilde('detalje', 11, 14),
    steder: { type: 'geojson', data: punkter, cluster: true, clusterRadius: 42, clusterMaxZoom: 13 },
    stationer: { type: 'geojson', data: stPunkter },
  },
  layers: [
    ...lag[tema],
    ...stLag(tema),
    { id: 'bunker', type: 'symbol', source: 'steder', filter: ['has', 'point_count'], layout: { 'icon-image': ['concat', 'c', ['to-string', ['get', 'point_count']]], 'icon-size': 1, 'icon-allow-overlap': true, 'icon-anchor': 'center' } },
    { id: 'boller', type: 'symbol', source: 'steder', filter: ['!', ['has', 'point_count']], layout: { 'icon-image': PIN, 'icon-size': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 12, 0.9, 16, 1.05], 'icon-allow-overlap': true, 'icon-anchor': 'bottom', 'icon-offset': [6, -2], 'symbol-sort-key': ['get', 'n'] }, paint: { 'icon-opacity': ['case', ['has', 'l'], 0.45, 1] } },
    { id: 'valgt', type: 'symbol', source: 'steder', filter: ['==', ['get', 'i'], -1], layout: { 'icon-image': PIN, 'icon-size': 1.35, 'icon-allow-overlap': true, 'icon-anchor': 'bottom', 'icon-offset': [6, -2] } },
  ],
});

const map = new Kort({
  container: 'kort',
  style: stil(mork() ? 'nat' : 'dag'),
  bounds: KBH,
  fitBoundsOptions: { padding: pad() },
  attributionControl: false,
  dragRotate: false,
  pitchWithRotate: false,
  touchPitch: false,
  maxPitch: 0,
  minZoom: -1,
  maxZoom: 18,
  renderWorldCopies: false,
  locale: {
    'Map.Title': 'Bollekortet',
    'ScrollZoomBlocker.CtrlMessage': 'Hold Ctrl nede og scroll for at zoome',
    'ScrollZoomBlocker.CmdMessage': 'Hold ⌘ nede og scroll for at zoome',
    'TouchPanBlocker.Message': 'Brug to fingre til at flytte kortet',
  },
});
map.touchZoomRotate.disableRotation();
map.keyboard.disableRotation();

map.setMissingStyleImageResolver((id) => {
  if (map.hasImage(id)) return;
  if (id[0] === 'p') {
    const [b, s] = id.slice(1).split(':');
    map.addImage(id, tegnPin(+b, s), { pixelRatio: PR });
  } else if (id[0] === 'c') {
    map.addImage(id, tegnBunke(+id.slice(1)), { pixelRatio: PR });
  } else if (id[0] === 't') {
    map.addImage(id, tegnStation(id.slice(1)), { pixelRatio: PR });
  } else if (id[0] === 'm') {
    map.addImage(id, (id.startsWith('mpapir') ? tegnPapir : tegnSkrav)(id.endsWith('nat')), { pixelRatio: PR });
  }
});

const ark = $('#sted');
const indhold = $('#sted .indhold');
const listeKnap = $('#liste');
const fin = matchMedia('(hover: hover) and (pointer: fine)');
let aktiv = -1, visning = '', fraListe = false, listeTop = 0;
const kr = (v) => `${Math.round(v)} kr.`;
const tal = (v) => v.toFixed(1).replace('.', ',');
const dato = (s) => new Date(`${s}T12:00:00`).toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' });
const NS = 'http://www.w3.org/2000/svg';
const ikon = (...d) => {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  for (const x of d) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', x);
    s.append(p);
  }
  return s;
};
const TYPER = { M: 'metro', S: 'S-tog', L: 'letbane', T: 'tog' };
const og = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} og ${a.at(-1)}` : a[0]);
const afst = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);
const skilt = (typer) => {
  const w = el('span', 'skilt');
  w.setAttribute('aria-hidden', 'true');
  for (const k of typer) {
    const i = el('i', null, k === 'T' ? null : k);
    if (k === 'T') i.append(ikon(TOG));
    w.append(i);
  }
  return w;
};

const prikker = (v) => {
  const w = el('span', 'prikker');
  const n = Math.max(6, Math.ceil(v));
  for (let k = 1; k <= n; k++) {
    const p = el('i');
    if (v >= k) p.className = k > 6 ? 'fuld ekstra' : 'fuld';
    else if (v > k - 1) p.className = 'halv';
    w.append(p);
  }
  return w;
};

const RAEKKER = [['bolle', 'Bollen'], ['ost', 'Osten'], ['smor', 'Smørret'], ['kaffe', 'Kaffen'], ['sodt', 'Det søde']];

const visit = (v, forst) => {
  const f = el('section', forst ? 'besog' : 'besog tidl');
  if (!forst) f.append(el('h3', null, `Også besøgt ${dato(v.dato)}`));
  const top = el('div', 'score');
  const stor = el('b', null, v.bmo != null ? tal(v.bmo) : '?');
  const tekst = el('span');
  tekst.append(el('strong', null, 'BMO-score'), el('small', null, 'ud af 6'));
  top.append(stor, tekst);
  if (v.kit != null) {
    const k = el('span', 'kit');
    k.append(el('strong', null, tal(v.kit)), el('small', null, 'med kaffe og sødt'));
    top.append(k);
  }
  f.append(top);
  const dl = el('dl', 'karakterer');
  for (const [k, navn] of RAEKKER) {
    if (v[k] == null) continue;
    const r = el('div');
    const dd = el('dd');
    dd.append(prikker(v[k]), el('span', 'v', String(v[k]).replace('.', ',')));
    r.append(el('dt', null, navn), dd);
    dl.append(r);
  }
  f.append(dl);
  const fakta = el('ul', 'fakta');
  if (v.pris != null) fakta.append(el('li', null, `Bolle med ost: ${kr(v.pris)}`));
  if (v.prisKit != null) fakta.append(el('li', null, `Med kaffe og sødt: ${kr(v.prisKit)}`));
  if (v.ostetype) fakta.append(el('li', null, `Osten: ${v.ostetype}`));
  if (fakta.children.length) f.append(fakta);
  if (v.link) {
    const a = el('a', 'ig', forst ? 'Se anmeldelsen på Instagram' : 'Se den anmeldelse');
    a.href = v.link; a.target = '_blank'; a.rel = 'noopener noreferrer';
    f.append(a);
  }
  return f;
};

const velg = (i) => {
  const j = i >= 0 && steder[i].st ? steder[i].st[0] : -1;
  map.setFilter('valgt', ['==', ['get', 'i'], i]);
  map.setFilter('boller', ['all', ['!', ['has', 'point_count']], ['!=', ['get', 'i'], i]]);
  map.setFilter('valgt-st', ['==', ['get', 'j'], j]);
  map.setFilter('stationer', ['!=', ['get', 'j'], j]);
};

const APPLE = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
const ud = (cls, tekst, href) => {
  const a = el('a', cls, tekst);
  a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
  return a;
};
const DEL = ['M12 3.5v11', 'M8 7.5l4-4 4 4', 'M8.5 10.5H6v9.5h12v-9.5h-2.5'];
const del = async (i, knap) => {
  const p = steder[i], s = p.besog[0].bmo, url = `${location.origin}/kort/#${SLUG[i]}`;
  if (navigator.share) {
    try { await navigator.share({ title: p.navn, text: `${p.navn}, ${p.by}: ${s != null ? `BMO-score ${tal(s)} på Bollekortet` : 'på Bollekortet'}`, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); } catch (e) { return; }
  knap.classList.add('ok');
  setTimeout(() => knap.classList.remove('ok'), 1800);
};
const delKnap = (i, tekst) => {
  const b = el('button', tekst ? 'ig del' : 'del rund');
  b.type = 'button';
  b.append(ikon(...DEL));
  if (tekst) b.append('Del'); else b.setAttribute('aria-label', 'Del');
  b.addEventListener('click', () => del(i, b));
  return b;
};
const adresse = (i) => { if (!inde) history.replaceState(history.state, '', i >= 0 ? `#${SLUG[i]}` : location.pathname + location.search); };
const stLinje = (p) => {
  const s = stationer[p.st[0]];
  const st = el('p', 'st');
  st.append(el('span', 'sr', `Nærmeste station, ${og([...s.typer].map((k) => TYPER[k]))}: `), skilt(s.typer), `${s.navn}, ${afst(p.st[1])}`);
  return st;
};
const fuldt = (paa) => {
  if (!smal.matches || visning !== 'sted' || ark.classList.contains('kort-ind') !== paa) return;
  const a = ark.offsetHeight;
  ark.classList.toggle('kort-ind', !paa);
  indhold.scrollTop = 0;
  const b = ark.offsetHeight;
  if (!ro.matches && Math.abs(a - b) > 1) ark.animate({ height: [`${a}px`, `${b}px`] }, { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1)' });
};

const aabnArk = () => {
  ark.hidden = false;
  requestAnimationFrame(() => ark.classList.add('ind'));
};

const aabnSted = (i, flyt = true, tast = false) => {
  const p = steder[i];
  if (visning === 'liste') { listeTop = indhold.scrollTop; fraListe = true; }
  visning = 'sted';
  aktiv = i;
  velg(i);
  ark.classList.remove('som-liste');
  listeKnap.setAttribute('aria-expanded', 'false');
  const v0 = p.besog[0];
  const hoved = el('header');
  const img = el('img');
  img.src = `../assets/bun-${p.bun}.svg`; img.alt = ''; img.width = 56; img.height = 56;
  const t = el('div');
  if (p.lukket) t.append(el('span', 'lukket-skilt', 'Lukket'));
  t.append(el('h2', null, p.navn), el('p', 'sub', `${p.by}, besøgt ${dato(v0.dato)}`));
  if (p.st) t.append(stLinje(p));
  hoved.append(img, t);
  const dele = [hoved, ...p.besog.map((v, k) => visit(v, k === 0))];
  const rute = APPLE ? `https://maps.apple.com/?daddr=${p.lat},${p.lon}` : `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`;
  const mere = el('div', 'mere');
  for (const [tekst, href] of [['Vis rute', rute], ['Hjemmeside', p.web], ['Se menu', p.menu]]) if (href && !p.lukket) mere.append(ud('ig', tekst, href));
  mere.append(delKnap(i, true));
  if (!p.lukket) mere.prepend(bedomKnap(i));
  dele[1].append(el('p', 'folk-linje'), mere);
  const kort = el('div', 'kort');
  const kt = el('div', 'kort-top');
  const score = el('b', 'kort-score');
  score.append(el('span', 'sr', 'BMO-score '), v0.bmo != null ? tal(v0.bmo) : '?');
  const kn = el('div');
  if (p.lukket) kn.append(el('span', 'lukket-skilt', 'Lukket'));
  kn.append(el('h2', null, p.navn), el('p', 'sub', p.by));
  if (p.st) kn.append(stLinje(p));
  if (v0.pris != null) kn.append(el('p', 'kort-pris', `Bolle med ost: ${kr(v0.pris)}`));
  kn.append(el('p', 'kort-folk'));
  kt.append(score, kn, delKnap(i, false));
  const kk = el('div', 'kort-knapper');
  if (!p.lukket) kk.append(bedomKnap(i), ud('ig alt', 'Vis rute', rute));
  else if (v0.link) kk.append(ud('ig alt', 'Instagram', v0.link));
  const info = el('button', 'ig alt detaljer', 'Info');
  info.type = 'button';
  info.addEventListener('click', () => fuldt(true));
  kk.append(info);
  kort.append(kt, kk);
  dele.unshift(kort);
  if (fraListe) {
    const b = el('button', 'tilbage');
    b.type = 'button';
    b.append(ikon('M14.5 6 8.5 12l6 6'), 'Liste');
    b.addEventListener('click', (e) => visListe(e.detail === 0 ? i : null));
    dele.unshift(b);
  }
  ark.classList.toggle('kort-ind', smal.matches);
  indhold.replaceChildren(...dele);
  indhold.scrollTop = 0;
  aabnArk();
  ark.setAttribute('aria-label', p.navn);
  adresse(i);
  visFolk(i);
  if (tast && fraListe) dele[0].focus({ preventScroll: true });
  if (flyt) {
    const r = ark.getBoundingClientRect();
    const top = smal.matches ? $('.top').getBoundingClientRect().bottom + 8 : 0;
    const bund = smal.matches ? Math.min(parseFloat(getComputedStyle(ark).bottom) + ark.offsetHeight + 8, innerHeight - top - 80) : 0;
    map[flyt === 'fly' ? 'flyTo' : 'easeTo']({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 14.5), padding: { top, bottom: bund, left: smal.matches ? 0 : r.width + 24, right: 0 }, duration: ro.matches ? 0 : flyt === 'fly' ? 1800 : 700 });
  }
};

const luk = () => {
  if (!visning) return;
  if (visning === 'liste') listeTop = indhold.scrollTop;
  visning = '';
  fraListe = false;
  if (aktiv >= 0) { aktiv = -1; velg(-1); }
  listeKnap.setAttribute('aria-expanded', 'false');
  adresse(-1);
  ark.classList.remove('ind');
  const done = () => { if (!visning) ark.hidden = true; };
  if (ro.matches) done(); else setTimeout(done, smal.matches ? 560 : 320);
  map.easeTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: ro.matches ? 0 : 400 });
};

const API = '/api/bedom.php';
const KRAEV = { bolle: true, ost: true, smor: true, kaffe: false, sodt: false };
let folk = null, folkT = 0, folkFra = 5, opgave = null;
const lager = (k, v) => {
  try {
    if (v === undefined) return JSON.parse(localStorage.getItem(k));
    localStorage.setItem(k, JSON.stringify(v));
  } catch (e) {}
  return null;
};
const mine = () => lager('bmo-bedom') || {};
const enhed = () => {
  let e = lager('bmo-enhed');
  if (typeof e !== 'string' || !/^[0-9a-f]{64}$/.test(e)) {
    e = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
    lager('bmo-enhed', e);
  }
  return e;
};
const hentFolk = async () => {
  if (folk && Date.now() - folkT < 60000) return folk;
  try {
    const r = await fetch(API, { cache: 'no-store' });
    if (r.ok) { const j = await r.json(); folk = j.steder || {}; folkFra = j.fra || folkFra; folkT = Date.now(); }
  } catch (e) {}
  return folk || {};
};
const folkTekst = (f, kort) => (!f || !f[0] ? 'Ingen har bedømt den endnu' : f[1] == null ? `${f[0]} har bedømt. Folkets score vises fra ${folkFra}.` : kort ? `Folkets score ${tal(f[1])} (${f[0]})` : `Folkets score ${tal(f[1])} fra ${f[0]} bedømmelser`);
const visFolk = async (i) => {
  const data = await hentFolk();
  if (aktiv !== i) return;
  const p = steder[i], f = data[p.slug], m = mine()[p.slug];
  for (const e of indhold.querySelectorAll('.kort-folk, .folk-linje')) {
    e.hidden = Boolean(p.lukket && !f?.[0]);
    e.textContent = folkTekst(f, e.classList.contains('kort-folk')) + (m ? `. Din: ${tal(m.bmo)}` : '');
  }
};
const enc = new TextEncoder();
const nul = (h) => {
  let z = 0;
  for (const b of h) { if (b) return z + Math.clz32(b) - 24; z += 8; }
  return z;
};
const arbejd = async (c, bits) => {
  for (let n = 0; n < 4294967296; n += 256) {
    const hs = await Promise.all(Array.from({ length: 256 }, (_, k) => crypto.subtle.digest('SHA-256', enc.encode(`${c}:${n + k}`))));
    const k = hs.findIndex((h) => nul(new Uint8Array(h)) >= bits);
    if (k >= 0) return n + k;
  }
  throw Object.assign(new Error('arbejde'), { kode: 'arbejde' });
};
const post = async (body) => {
  let r;
  try { r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch (e) { throw Object.assign(new Error('net'), { kode: 'net' }); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'net'), { kode: j.error || 'net' });
  return j;
};
const nyOpgave = () => {
  const t = Date.now();
  opgave = post({ action: 'start' }).then(async (r) => ({ c: r.c, n: await arbejd(r.c, r.bits), t }));
  opgave.catch(() => { opgave = null; });
  return opgave;
};
const indsend = async (body) => {
  for (let f = 0; f < 3; f++) {
    const o = await (opgave || nyOpgave()).catch(() => nyOpgave());
    if (Date.now() - o.t > 25 * 60000) { opgave = null; continue; }
    try {
      const svar = await post({ ...body, c: o.c, n: o.n });
      opgave = null;
      return svar;
    } catch (e) {
      if (e.kode === 'tid') { await new Promise((r) => setTimeout(r, 4200 - (Date.now() - o.t) % 4200)); continue; }
      opgave = null;
      if (e.kode !== 'token' && e.kode !== 'arbejde') throw e;
    }
  }
  throw Object.assign(new Error('net'), { kode: 'net' });
};
const BESKED = { rate: 'Du har bedømt mange boller på kort tid. Prøv igen senere.', igen: 'Stedet er allerede bedømt fra dit netværk for nylig.', travlt: 'Der er kommet usædvanligt mange bedømmelser i dag. Prøv igen i morgen.', lukket: 'Stedet er lukket.' };
const bmoAf = (k) => {
  const t = [k.bolle, k.ost, k.smor], x = 2 * (3 * k.bolle + 2 * k.ost + k.smor) - (Math.max(...t) - Math.min(...t));
  return Math.floor((10 * x + 6) / 12) / 10;
};
const kitAf = (k) => {
  if (k.kaffe == null || k.sodt == null) return null;
  const t = [k.bolle, k.ost, k.smor, k.kaffe, k.sodt], y = 2 * (3 * k.bolle + 2 * k.ost + 2 * k.sodt + k.smor + k.kaffe) - (Math.max(...t) - Math.min(...t));
  return Math.floor((10 * y + 9) / 18) / 10;
};
const glid = (fn) => {
  const a = smal.matches ? ark.offsetHeight : 0;
  fn();
  indhold.scrollTop = 0;
  if (!smal.matches || ro.matches) return;
  const b = ark.offsetHeight;
  if (Math.abs(a - b) > 1) ark.animate({ height: [`${a}px`, `${b}px`] }, { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1)' });
};
const tilbageTil = (i) => {
  const b = el('button', 'tilbage');
  b.type = 'button';
  b.append(ikon('M14.5 6 8.5 12l6 6'), steder[i].navn);
  b.addEventListener('click', () => aabnSted(i, false));
  return b;
};
const bedomKnap = (i) => {
  const b = el('button', 'ig bedom-knap', 'Bedøm');
  b.type = 'button';
  b.addEventListener('click', (e) => bedom(i, e.detail === 0));
  return b;
};
const scoreRad = (titel) => {
  const top = el('div', 'score din');
  const stor = el('b', null, '–');
  const tekst = el('span');
  const lille = el('small', null, 'Vælg bolle, ost og smør');
  tekst.append(el('strong', null, titel), lille);
  const kit = el('span', 'kit');
  kit.hidden = true;
  top.append(stor, tekst, kit);
  return { top, stor, lille, kit };
};
const bedom = (i, tast) => {
  const p = steder[i], min = mine()[p.slug];
  visning = 'bedom';
  if (!opgave) nyOpgave();
  const h = el('h2', null, 'Bedøm bollen');
  h.tabIndex = -1;
  const form = el('form', 'bedom');
  form.noValidate = true;
  form.setAttribute('aria-label', `Bedøm bollen hos ${p.navn}`);
  const live = scoreRad('Din BMO-score');
  form.append(live.top);
  for (const [k, navn] of RAEKKER) {
    const fs = el('fieldset', 'karakter');
    const lg = el('legend', null, navn);
    if (!KRAEV[k]) lg.append(el('small', null, ' (valgfri)'));
    const r = el('div', 'tal6');
    for (const v of KRAEV[k] ? [1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5, 6]) {
      const lab = el('label');
      const inp = el('input');
      Object.assign(inp, { type: 'radio', name: k, value: String(v) });
      if (!v) inp.setAttribute('aria-label', `Ingen karakter for ${navn.toLowerCase()}`);
      inp.checked = min?.k?.[k] != null ? min.k[k] === v : !v;
      lab.append(inp, el('span', null, v ? String(v) : '–'));
      r.append(lab);
    }
    fs.append(lg, r);
    form.append(fs);
  }
  const prisLab = el('label', 'pris-felt', 'Hvad kostede den?');
  const pris = el('input');
  Object.assign(pris, { type: 'number', inputMode: 'numeric', min: '5', max: '250', step: '1', placeholder: 'kr.' });
  if (min?.pris) pris.value = String(min.pris);
  prisLab.append(pris);
  const send = el('button', 'ig send', min ? 'Opdatér bedømmelse' : 'Send bedømmelse');
  send.type = 'submit';
  const status = el('p', 'status');
  status.setAttribute('aria-live', 'polite');
  const fint = el('p', 'fint', 'Anonymt: intet navn, intet login og ingen cookies. Vi tjekker ikke, om du har købt bollen. Hver browser tæller én gang pr. sted, en ny bedømmelse erstatter den gamle, og der kan kun komme få nye fra samme netværk. En lille regneopgave i din browser holder robotter ude. ');
  const mere = el('a', null, 'Læs mere');
  mere.href = '/#privatliv'; mere.target = '_top';
  fint.append(mere);
  const bar = el('div', 'send-bar');
  bar.append(status, send);
  form.append(prisLab, fint, bar);
  const laes = () => {
    const k = {};
    for (const n of Object.keys(KRAEV)) {
      const v = Number(form.querySelector(`input[name="${n}"]:checked`)?.value || 0);
      k[n] = v || null;
    }
    return k;
  };
  const opdater = () => {
    const k = laes(), klar = Boolean(k.bolle && k.ost && k.smor);
    send.disabled = !klar;
    live.stor.textContent = klar ? tal(bmoAf(k)) : '–';
    live.lille.textContent = klar ? 'ud af 6' : 'Vælg bolle, ost og smør';
    const kit = klar ? kitAf(k) : null;
    live.kit.hidden = kit == null;
    if (kit != null) live.kit.replaceChildren(el('strong', null, tal(kit)), el('small', null, 'med kaffe og sødt'));
  };
  form.addEventListener('change', opdater);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const k = laes();
    if (!k.bolle || !k.ost || !k.smor || send.disabled) return;
    const kroner = pris.value.trim() ? Math.round(Number(pris.value)) : null;
    if (kroner != null && !(kroner >= 5 && kroner <= 250)) { status.textContent = 'Skriv en pris mellem 5 og 250 kr.'; pris.focus(); return; }
    send.disabled = true;
    send.textContent = 'Sender…';
    status.textContent = '';
    try {
      const svar = await indsend({ action: 'bedom', enhed: enhed(), sted: p.slug, k, pris: kroner });
      const alle = mine();
      alle[p.slug] = { k, pris: kroner, bmo: svar.bmo, kit: svar.kit };
      lager('bmo-bedom', alle);
      if (folk) folk[p.slug] = svar.folk;
      if (visning === 'bedom' && aktiv === i) tak(i, svar);
    } catch (err) {
      status.textContent = BESKED[err.kode] || 'Det gik ikke. Prøv igen om lidt.';
      send.textContent = min ? 'Opdatér bedømmelse' : 'Send bedømmelse';
      send.disabled = false;
    }
  });
  glid(() => {
    ark.classList.remove('kort-ind', 'som-liste');
    indhold.replaceChildren(tilbageTil(i), h, el('p', 'sub', `${p.navn}, ${p.by}. Giv hver del 1 til 6.`), form);
  });
  opdater();
  if (tast) h.focus({ preventScroll: true });
};
const tak = (i, svar) => {
  const p = steder[i], v0 = p.besog[0];
  const h = el('h2', null, 'Tak!');
  h.tabIndex = -1;
  const r = scoreRad('Din BMO-score');
  r.stor.textContent = tal(svar.bmo);
  r.lille.textContent = 'ud af 6';
  if (svar.kit != null) { r.kit.hidden = false; r.kit.append(el('strong', null, tal(svar.kit)), el('small', null, 'med kaffe og sødt')); }
  const fakta = el('ul', 'fakta');
  if (v0.bmo != null) fakta.append(el('li', null, `Bolle med Ost gav ${tal(v0.bmo)}`));
  fakta.append(el('li', null, folkTekst(svar.folk, false)));
  const kn = el('div', 'tak-knapper');
  const ret = el('button', 'ig', 'Ret');
  ret.type = 'button';
  ret.addEventListener('click', (e) => bedom(i, e.detail === 0));
  const tilbage = el('button', 'ig alt', 'Tilbage til stedet');
  tilbage.type = 'button';
  tilbage.addEventListener('click', () => aabnSted(i, false));
  const slet = el('button', 'ryd', 'Slet min bedømmelse');
  slet.type = 'button';
  const status = el('p', 'status');
  status.setAttribute('aria-live', 'polite');
  slet.addEventListener('click', async () => {
    if (!slet.dataset.sikker) { slet.dataset.sikker = '1'; slet.textContent = 'Tryk igen for at slette'; return; }
    slet.disabled = true;
    try {
      const s = await post({ action: 'slet', enhed: enhed(), sted: p.slug });
      const alle = mine();
      delete alle[p.slug];
      lager('bmo-bedom', alle);
      if (folk) folk[p.slug] = s.folk;
      aabnSted(i, false);
    } catch (err) {
      status.textContent = BESKED[err.kode] || 'Det gik ikke. Prøv igen om lidt.';
      slet.disabled = false;
    }
  });
  kn.append(ret, tilbage, slet);
  glid(() => indhold.replaceChildren(tilbageTil(i), h, r.top, fakta, kn, status));
  h.focus({ preventScroll: true });
};

const ren = (s) => s.toLocaleLowerCase('da').normalize('NFD').replace(/\p{M}/gu, '').replace(/æ/g, 'ae').replace(/ø/g, 'o');
const SLUG = steder.map((p) => p.slug);
const orden = steder.map((_, i) => i).sort((a, b) => (steder[a].lukket ?? 0) - (steder[b].lukket ?? 0) || (steder[b].besog[0].bmo ?? -1) - (steder[a].besog[0].bmo ?? -1) || steder[a].navn.localeCompare(steder[b].navn, 'da'));
let listeEl = null, soeg = null, antal = null, ryd = null, alle = null, rader = [], raekke = [], mig = null, prik = null;
const meter = (a, b) => {
  const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
};
const langt = (m) => (m < 100000 ? afst(m) : `${Math.round(m / 1000).toLocaleString('da')} km`);
const BYDELE = ['Nørrebro', 'Østerbro', 'Indre by', 'Frederiksberg', 'Amager', 'Vesterbro', 'Nordvest'];
const omraade = (p) => (BYDELE.includes(p.by) ? p.by : meter(p, { lat: 55.676, lon: 12.568 }) < 15000 ? 'Resten af KBH' : p.by === 'Aarhus' ? 'Aarhus' : p.lat > 54.5 && p.lat < 57.8 && p.lon > 8 && p.lon < 15.2 ? 'Resten af Danmark' : 'Udlandet');
const NAER = { navn: 'Nær mig' };
const CHIPS = [
  NAER,
  { navn: 'Score 5+', test: (p) => p.besog[0].bmo >= 5 },
  { navn: 'Under 35 kr.', test: (p) => p.besog[0].pris != null && p.besog[0].pris < 35 },
  ...[...BYDELE, 'Resten af KBH', 'Aarhus', 'Resten af Danmark', 'Udlandet'].map((n) => ({ navn: n, gruppe: 'sted', test: (p) => omraade(p) === n })),
  ...[['Vesterhavsost', 'vesterhavsost'], ['Gammel knas', 'gammel knas'], ['Danbo', 'danbo'], ['Comté', 'comte']].map(([n, k]) => ({ navn: n, gruppe: 'ost', test: (p) => p.besog.some((v) => ren(v.ostetype || '').includes(k)) })),
];
const valgte = new Set();
const filtrer = (flyt) => {
  const ord = ren(soeg.value).split(/\s+/).filter(Boolean);
  const aktive = CHIPS.filter((c) => c.test && valgte.has(c));
  const vis = new Set();
  for (const r of rader) {
    const p = steder[r.i];
    r.li.hidden = !(ord.every((w) => r.tekst.includes(w)) && aktive.every((c) => c.test(p)) && !(mig && p.lukket));
    if (!r.li.hidden) vis.add(r.i);
  }
  const n = vis.size;
  antal.textContent = !ord.length && !aktive.length ? (mig ? 'Nærmeste først' : 'Højeste BMO-score først') : n ? `${n} ${n === 1 ? 'sted' : 'steder'}` : 'Ingen steder fundet';
  ryd.hidden = !valgte.size;
  listeKnap.classList.toggle('filter', n < steder.length);
  map.getSource('steder')?.setData(n === steder.length ? punkter : { ...punkter, features: punkter.features.filter((f) => vis.has(f.properties.i)) });
  indhold.scrollTop = 0;
  if (!flyt || !n) return;
  const r = ark.getBoundingClientRect(), kant = { ...pad(), left: smal.matches ? pad().left : r.width + 48 };
  if (mig && !aktive.length && !ord.length) map.easeTo({ center: [mig.lon, mig.lat], zoom: Math.max(map.getZoom(), 13.5), padding: { top: 0, bottom: 0, left: smal.matches ? 0 : r.width + 24, right: 0 }, duration: ro.matches ? 0 : 900 });
  else map.fitBounds(ramme([...vis].map((i) => steder[i])), { padding: kant, maxZoom: 15, duration: ro.matches ? 0 : 900 });
};
const sorter = () => {
  raekke = mig ? [...rader].sort((a, b) => a.d - b.d) : rader;
  alle.append(...raekke.map((r) => r.li));
  for (const r of rader) r.sub.textContent = [steder[r.i].by, steder[r.i].lukket ? 'lukket' : '', mig ? langt(r.d) : ''].filter(Boolean).join(', ');
};
const vaelgChip = (c, knap, knapper) => {
  if (c !== NAER) {
    if (valgte.has(c)) valgte.delete(c);
    else {
      for (const x of CHIPS) if (c.gruppe && x.gruppe === c.gruppe) valgte.delete(x);
      valgte.add(c);
    }
    knapper.forEach((k, j) => k.setAttribute('aria-pressed', String(valgte.has(CHIPS[j]))));
    return filtrer(true);
  }
  if (valgte.has(NAER)) {
    valgte.delete(NAER);
    mig = null;
    if (prik) prik.remove();
    knap.setAttribute('aria-pressed', 'false');
    sorter();
    return filtrer(false);
  }
  knap.classList.add('vent');
  navigator.geolocation.getCurrentPosition((pos) => {
    knap.classList.remove('vent');
    mig = { lat: pos.coords.latitude, lon: pos.coords.longitude };
    for (const r of rader) r.d = meter(mig, steder[r.i]);
    valgte.add(NAER);
    knap.setAttribute('aria-pressed', 'true');
    if (!prik) prik = new Marker({ element: el('div', 'mig') });
    prik.setLngLat([mig.lon, mig.lat]).addTo(map);
    sorter();
    filtrer(true);
  }, () => {
    knap.classList.remove('vent');
    antal.textContent = 'Din placering kunne ikke findes';
  }, { maximumAge: 300000, timeout: 12000 });
};
const lavListe = () => {
  listeEl = el('div', 'liste');
  const top = el('div', 'soeg');
  const felt = el('label', 'felt');
  soeg = el('input');
  Object.assign(soeg, { type: 'search', placeholder: 'Søg sted, bydel eller station', autocomplete: 'off', spellcheck: false, enterKeyHint: 'search' });
  soeg.setAttribute('aria-label', 'Søg blandt stederne');
  felt.append(ikon('M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', 'M15.5 15.5 20 20'), soeg);
  const chips = el('div', 'chips');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Filtre');
  const knapper = CHIPS.map((c) => {
    const k = el('button', 'chip', c.navn);
    k.type = 'button';
    k.setAttribute('aria-pressed', 'false');
    if (c === NAER && !navigator.geolocation) k.hidden = true;
    k.addEventListener('click', () => vaelgChip(c, k, knapper));
    return k;
  });
  chips.append(...knapper);
  const linje = el('div', 'linje');
  antal = el('p', 'antal', 'Højeste BMO-score først');
  antal.setAttribute('aria-live', 'polite');
  ryd = el('button', 'ryd', 'Ryd filtre');
  ryd.type = 'button';
  ryd.hidden = true;
  ryd.addEventListener('click', () => {
    if (valgte.has(NAER)) vaelgChip(NAER, knapper[0], knapper);
    valgte.clear();
    knapper.forEach((k) => k.setAttribute('aria-pressed', 'false'));
    filtrer(false);
  });
  linje.append(antal, ryd);
  top.append(felt, chips, linje);
  alle = el('ul', 'alle');
  rader = orden.map((i) => {
    const p = steder[i];
    const li = el('li');
    const knap = el('button', p.lukket ? 'rad lukket-rad' : 'rad');
    knap.type = 'button';
    const img = el('img');
    img.src = `../assets/bun-${p.bun}.svg`; img.alt = ''; img.width = 44; img.height = 31;
    const nv = el('span', 'nv');
    const sub = el('small', null, p.lukket ? `${p.by}, lukket` : p.by);
    nv.append(el('b', null, p.navn), sub);
    const s = p.besog[0].bmo;
    knap.append(img, nv, el('span', 'pt', s != null ? tal(s) : '?'));
    knap.addEventListener('click', (e) => aabnSted(i, true, e.detail === 0));
    li.append(knap);
    alle.append(li);
    const st = p.st ? stationer[p.st[0]].navn : '';
    return { i, li, knap, sub, d: 0, tekst: ren([p.navn, p.by, st, p.lukket ? 'lukket' : '', ...p.besog.map((v) => v.ostetype || '')].join(' ')) };
  });
  raekke = rader;
  soeg.addEventListener('input', () => filtrer(false));
  soeg.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const r = raekke.find((x) => !x.li.hidden);
    if (r) aabnSted(r.i, true, true);
  });
  listeEl.append(top, alle);
};
const visListe = (fokus) => {
  if (!listeEl) lavListe();
  if (aktiv >= 0) { aktiv = -1; velg(-1); }
  visning = 'liste';
  fraListe = false;
  ark.classList.remove('kort-ind');
  ark.classList.add('som-liste');
  indhold.replaceChildren(listeEl);
  indhold.scrollTop = listeTop;
  ark.setAttribute('aria-label', 'Alle steder');
  listeKnap.setAttribute('aria-expanded', 'true');
  adresse(-1);
  aabnArk();
  const r = rader.find((x) => x.i === fokus);
  if (r && !r.li.hidden) r.knap.focus({ preventScroll: true });
  else if (fokus === 'soeg') soeg.focus({ preventScroll: true });
};
listeKnap.addEventListener('click', () => (visning === 'liste' ? luk() : visListe(fin.matches ? 'soeg' : null)));
$('#find').addEventListener('click', () => visListe('soeg'));
let sidst = -1;
$('#held').addEventListener('click', (e) => {
  const syn = rader.filter((r) => !r.li.hidden).map((r) => r.i);
  let pulje = (syn.length ? syn : orden).filter((i) => !steder[i].lukket && i !== sidst);
  if (mig) { const naer = pulje.filter((i) => meter(mig, steder[i]) < 3000); if (naer.length) pulje = naer; }
  const gode = pulje.filter((i) => steder[i].besog[0].bmo >= 4.5);
  if (gode.length) pulje = gode;
  if (!pulje.length) return;
  sidst = pulje[Math.floor(Math.random() * pulje.length)];
  if (!ro.matches) e.currentTarget.querySelector('svg').animate({ transform: ['rotate(0deg) scale(1)', 'rotate(200deg) scale(1.25)', 'rotate(360deg) scale(1)'] }, { duration: 650, easing: 'cubic-bezier(.3,1.3,.5,1)' });
  aabnSted(sidst, 'fly');
});

map.on('click', 'boller', (e) => {
  const f = e.features[0];
  if (f) aabnSted(f.properties.i);
});
map.on('click', 'bunker', async (e) => {
  const f = e.features[0];
  const z = await map.getSource('steder').getClusterExpansionZoom(f.properties.cluster_id);
  map.easeTo({ center: f.geometry.coordinates, zoom: Math.min(z + 0.3, 16), duration: ro.matches ? 0 : 600 });
});
map.on('click', (e) => {
  if (!map.queryRenderedFeatures(e.point, { layers: ['boller', 'bunker', 'valgt'] }).length) luk();
});
for (const l of ['boller', 'bunker']) {
  map.on('mouseenter', l, () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', l, () => { map.getCanvas().style.cursor = ''; });
}

$('#sted .x').addEventListener('click', luk);
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !visning) return;
  const fokus = ark.contains(document.activeElement);
  luk();
  if (fokus) listeKnap.focus({ preventScroll: true });
});

$('#ind').addEventListener('click', () => map.zoomIn());
$('#ud').addEventListener('click', () => map.zoomOut());
const verden = $('#verden');
const visAlt = () => {
  const ude = verden.getAttribute('aria-pressed') !== 'true';
  verden.setAttribute('aria-pressed', String(ude));
  verden.querySelector('span').textContent = ude ? 'København' : 'Hele verden';
  luk();
  map.fitBounds(ude ? ALT : KBH, { padding: pad(), duration: ro.matches ? 0 : 1600 });
};
verden.addEventListener('click', visAlt);

const tema = $('#tema');
const mal = (nat) => {
  const t = nat ? 'nat' : 'dag';
  for (const l of [...lag[t], ...stLag(t)]) {
    for (const [k, v] of Object.entries(l.paint || {})) map.setPaintProperty(l.id, k, v);
  }
};
const settTema = (nat) => {
  root.classList.toggle('dark', nat);
  tema.setAttribute('aria-pressed', String(nat));
  document.querySelector('meta[name="theme-color"]').content = nat ? '#141B2F' : '#F9F3E8';
  if (root.classList.contains('klar')) mal(nat);
  else map.once('load', () => mal(mork()));
};
tema.setAttribute('aria-pressed', String(mork()));
tema.addEventListener('click', () => {
  const nat = !mork();
  settTema(nat);
  try { localStorage.setItem('bmo-mode', nat ? 'dark' : 'light'); } catch (e) {}
});
const synk = () => {
  let nat = false;
  try { nat = localStorage.getItem('bmo-mode') === 'dark'; } catch (e) {}
  if (nat !== mork()) settTema(nat);
};
addEventListener('storage', (e) => { if (e.key === 'bmo-mode') synk(); });
addEventListener('pageshow', (e) => { if (e.persisted) synk(); });

$('.tal').textContent = `${steder.length} steder, ${steder.reduce((n, p) => n + p.besog.length, 0)} anmeldelser`;
const kredit = $('.kredit');
const info = $('.kredit .info');
const fold = (aaben) => {
  kredit.classList.toggle('lukket', !aaben);
  info.setAttribute('aria-expanded', String(aaben));
};
info.addEventListener('click', () => fold(kredit.classList.contains('lukket')));
const inde = window.parent !== window;
const tidKredit = () => {
  const t = setTimeout(() => fold(false), 5000);
  map.once('movestart', () => { clearTimeout(t); fold(false); });
};
const fraHash = () => SLUG.indexOf(decodeURIComponent(location.hash.slice(1)).toLowerCase());
addEventListener('hashchange', () => { const i = fraHash(); if (i >= 0) aabnSted(i, 'fly'); });
map.once('load', () => {
  root.classList.add('klar');
  const h = inde ? -1 : fraHash();
  if (h >= 0) aabnSted(h, 'fly');
  if (inde) parent.postMessage('kort-klar', location.origin);
  else tidKredit();
});
if (inde) {
  $('.hjem').addEventListener('click', (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    parent.postMessage(e.detail ? 'kort-hjem' : 'kort-hjem-tast', location.origin);
  });
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== parent) return;
    if (Array.isArray(e.data?.kant)) { ['--sat', '--sar', '--sab', '--sal'].forEach((k, i) => root.style.setProperty(k, `${Math.max(0, +e.data.kant[i] || 0)}px`)); return; }
    if (e.data !== 'kort-vist') return;
    fold(true);
    tidKredit();
  });
} else {
  $('.hjem').addEventListener('click', (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if ($('.portal')) return;
    try { sessionStorage.setItem('bmo-hjem', (e.detail ? 'm' : 'k') + Date.now()); } catch (x) {}
    const url = e.currentTarget.href;
    if (ro.matches) { location.href = url; return; }
    const r = e.currentTarget.getBoundingClientRect(), x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
    const R = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 2;
    const d = el('div', 'portal');
    document.body.append(d);
    d.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${R}px at ${x}px ${y}px)`] }, { duration: 480, easing: 'cubic-bezier(.25,0,.2,1)', fill: 'forwards' }).finished.then(() => { location.href = url; });
  });
  addEventListener('pageshow', (e) => { if (e.persisted) $('.portal')?.remove(); });
}
