import { Map as Kort, addProtocol, setTrustedTypesPolicy } from './lib/maplibre-gl.mjs';
import { lag } from './stil.js?v=1';
import { steder, punkter } from './steder.js?v=1';

const WORKER = '/map/lib/maplibre-gl-worker.mjs';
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

const ramme = (liste) => liste.reduce((b, p) => [[Math.min(b[0][0], p.lon), Math.min(b[0][1], p.lat)], [Math.max(b[1][0], p.lon), Math.max(b[1][1], p.lat)]], [[180, 90], [-180, -90]]);
const KBH = [[12.515, 55.655], [12.61, 55.715]];
const ALT = ramme(steder);
const pad = () => (smal.matches ? { top: 90, bottom: 40, left: 30, right: 30 } : { top: 110, bottom: 60, left: 80, right: 100 });

const kilde = (navn, min, max) => ({ type: 'vector', tiles: [`pmt://${navn}/{z}/{x}/{y}`], minzoom: min, maxzoom: max });
const PIN = ['concat', 'p', ['get', 'b'], ':', ['get', 's']];
const stil = (tema) => ({
  version: 8,
  glyphs: `${location.origin}/map/fonts/{fontstack}/{range}.pbf`,
  sources: {
    verden: kilde('verden', 0, 5),
    region: kilde('region', 6, 10),
    detalje: kilde('detalje', 11, 14),
    steder: { type: 'geojson', data: punkter, cluster: true, clusterRadius: 42, clusterMaxZoom: 13 },
  },
  layers: [
    ...lag[tema],
    { id: 'bunker', type: 'symbol', source: 'steder', filter: ['has', 'point_count'], layout: { 'icon-image': ['concat', 'c', ['to-string', ['get', 'point_count']]], 'icon-size': 1, 'icon-allow-overlap': true, 'icon-anchor': 'center' } },
    { id: 'boller', type: 'symbol', source: 'steder', filter: ['!', ['has', 'point_count']], layout: { 'icon-image': PIN, 'icon-size': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 12, 0.9, 16, 1.05], 'icon-allow-overlap': true, 'icon-anchor': 'bottom', 'icon-offset': [6, -2], 'symbol-sort-key': ['get', 'n'] } },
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
  }
});

const ark = $('#sted');
const indhold = $('#sted .indhold');
let aktiv = -1;
const kr = (v) => `${Math.round(v)} kr.`;
const tal = (v) => v.toFixed(1).replace('.', ',');
const dato = (s) => new Date(`${s}T12:00:00`).toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' });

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
  map.setFilter('valgt', ['==', ['get', 'i'], i]);
  map.setFilter('boller', ['all', ['!', ['has', 'point_count']], ['!=', ['get', 'i'], i]]);
};

const aabnSted = (i, flyt = true) => {
  const p = steder[i];
  aktiv = i;
  velg(i);
  const v0 = p.besog[0];
  const hoved = el('header');
  const img = el('img');
  img.src = `../assets/bun-${p.bun}.svg`; img.alt = ''; img.width = 56; img.height = 56;
  const t = el('div');
  t.append(el('h2', null, p.navn), el('p', 'sub', `${p.by}, besøgt ${dato(v0.dato)}`));
  hoved.append(img, t);
  indhold.replaceChildren(hoved, ...p.besog.map((v, k) => visit(v, k === 0)));
  indhold.scrollTop = 0;
  ark.hidden = false;
  requestAnimationFrame(() => ark.classList.add('ind'));
  ark.setAttribute('aria-label', p.navn);
  if (flyt) {
    const h = smal.matches ? ark.getBoundingClientRect().height || innerHeight * 0.5 : 0;
    const w = smal.matches ? 0 : ark.getBoundingClientRect().width + 24;
    map.easeTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 14.5), padding: { top: 0, bottom: h, left: w, right: 0 }, duration: ro.matches ? 0 : 700 });
  }
};

const luk = () => {
  if (aktiv < 0) return;
  aktiv = -1;
  velg(-1);
  ark.classList.remove('ind');
  const done = () => { if (aktiv < 0) ark.hidden = true; };
  if (ro.matches) done(); else setTimeout(done, 320);
  map.easeTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: ro.matches ? 0 : 400 });
};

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
addEventListener('keydown', (e) => { if (e.key === 'Escape') luk(); });

let start = null;
const greb = $('#sted .greb');
greb.addEventListener('pointerdown', (e) => {
  if (!smal.matches) return;
  start = { y: e.clientY, t: performance.now() };
  greb.setPointerCapture(e.pointerId);
  ark.style.transition = 'none';
});
greb.addEventListener('pointermove', (e) => {
  if (!start) return;
  ark.style.transform = `translateY(${Math.max(0, e.clientY - start.y)}px)`;
});
const slip = (e) => {
  if (!start) return;
  const dy = e.clientY - start.y, fart = dy / Math.max(1, performance.now() - start.t);
  start = null;
  ark.style.transition = '';
  ark.style.transform = '';
  if (dy > 90 || fart > 0.6) luk();
};
greb.addEventListener('pointerup', slip);
greb.addEventListener('pointercancel', slip);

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
  for (const l of lag[nat ? 'nat' : 'dag']) {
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
map.once('load', () => {
  root.classList.add('klar');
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
    if (e.origin !== location.origin || e.source !== parent || e.data !== 'kort-vist') return;
    fold(true);
    tidKredit();
  });
}
