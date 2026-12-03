import { Map as Kort, Marker, addProtocol, setTrustedTypesPolicy } from './lib/maplibre-gl.mjs';
import { lag } from './stil.js?v=2';
import { steder, punkter, stationer } from './steder.js?v=6';

const WORKER = '/kort/lib/maplibre-gl-worker.mjs';
if (window.trustedTypes) {
  setTrustedTypesPolicy(
    trustedTypes.createPolicy('kort', {
      createScriptURL: u => {
        const x = new URL(u, location.href);
        if (x.origin === location.origin && x.pathname === WORKER) return x.href;
        throw new TypeError('Blokeret script: ' + u);
      },
      createHTML: () => {
        throw new TypeError('HTML er slået fra');
      },
    }),
  );
}

const arkiv = {};
const gunzip = async b =>
  new Uint8Array(
    await new Response(
      new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer(),
  );

const hent = async (url, a, n, signal) => {
  const r = await fetch(url, { headers: { Range: `bytes=${a}-${a + n - 1}` }, signal });
  if (r.status !== 206 && r.status !== 200) throw new Error(`${url}: ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer());
  return r.status === 200 && b.length > n ? b.subarray(a, a + n) : b;
};

const mappe = b => {
  let i = 0;
  const v = () => {
    let x = 0,
      s = 1,
      c;
    do {
      c = b[i++];
      x += (c & 0x7f) * s;
      s *= 128;
    } while (c >= 0x80);
    return x;
  };
  const n = v(),
    id = [],
    run = [],
    len = [],
    off = [];
  let last = 0;
  for (let k = 0; k < n; k++) {
    last += v();
    id.push(last);
  }
  for (let k = 0; k < n; k++) run.push(v());
  for (let k = 0; k < n; k++) len.push(v());
  for (let k = 0; k < n; k++) {
    const x = v();
    off.push(x === 0 && k > 0 ? off[k - 1] + len[k - 1] : x - 1);
  }
  return { id, run, len, off };
};

const aabn = navn =>
  arkiv[navn] ||
  (arkiv[navn] = (async () => {
    const url = `tiles/${navn}.pmtiles?v=1`;
    const b = await hent(url, 0, 16384);
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const u = o => Number(d.getBigUint64(o, true));
    const rodOff = u(8),
      rodLen = u(16);
    return {
      url,
      blade: u(40),
      data: u(56),
      rod: mappe(await gunzip(b.subarray(rodOff, rodOff + rodLen))),
      cache: new Map(),
    };
  })());

const tileId = (z, x, y) => {
  let acc = (4 ** z - 1) / 3;
  for (let a = z - 1; a >= 0; a--) {
    const s = 2 ** a,
      rx = x & s ? 1 : 0,
      ry = y & s ? 1 : 0;
    acc += s * s * ((3 * rx) ^ ry);
    if (ry === 0) {
      if (rx === 1) {
        x = s - 1 - x;
        y = s - 1 - y;
      }
      [x, y] = [y, x];
    }
  }
  return acc;
};

const find = async (a, t, signal) => {
  let dir = a.rod;
  for (let depth = 0; depth < 4; depth++) {
    let lo = 0,
      hi = dir.id.length - 1;
    if (hi < 0 || t < dir.id[0]) return null;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (dir.id[m] <= t) lo = m;
      else hi = m - 1;
    }
    if (dir.run[lo] === 0) {
      const k = dir.off[lo];
      if (!a.cache.has(k))
        a.cache.set(
          k,
          hent(a.url, a.blade + k, dir.len[lo], signal)
            .then(gunzip)
            .then(mappe),
        );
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
const $ = s => document.querySelector(s);
const el = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
};

const bunImg = await Promise.all(
  [1, 2, 3, 4, 5, 6].map(async n => {
    const i = new Image();
    i.src = `../assets/bun-${n}.svg`;
    await i.decode();
    return i;
  }),
);
await document.fonts.load('700 13px "DM Sans"').catch(() => {});

const PR = 2;
const lærred = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w * PR;
  c.height = h * PR;
  const g = c.getContext('2d');
  g.scale(PR, PR);
  return [c, g];
};

const tegnPin = (b, s, folket) => {
  const [c, g] = lærred(60, 54);
  g.save();
  g.shadowColor = 'rgba(43,29,20,.35)';
  g.shadowOffsetY = 2.5;
  g.shadowBlur = 3;
  g.drawImage(bunImg[b - 1], 1, 17, 46, 32.6);
  g.restore();
  if (folket) {
    g.fillStyle = '#FFB43F';
    g.strokeStyle = '#2B1D14';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(9, 43, 8, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#2B1D14';
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 2.2 : 5,
        a = -Math.PI / 2 + (k * Math.PI) / 5;
      g.lineTo(9 + r * Math.cos(a), 43 + r * Math.sin(a));
    }
    g.fill();
  }
  if (s) {
    g.font = '700 12px "DM Sans", sans-serif';
    const w = Math.max(28, g.measureText(s).width + 14);
    const x = 57 - w,
      y = 2;
    g.fillStyle = '#2B1D14';
    g.beginPath();
    g.roundRect(x + 2, y + 2, w, 20, 10);
    g.fill();
    g.fillStyle = '#FF632C';
    g.strokeStyle = '#2B1D14';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(x, y, w, 20, 10);
    g.fill();
    g.stroke();
    g.fillStyle = '#2B1D14';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(s, x + w / 2, y + 10.5);
  }
  return g.getImageData(0, 0, c.width, c.height);
};

const tegnBunke = n => {
  const [c, g] = lærred(64, 56);
  g.save();
  g.shadowColor = 'rgba(43,29,20,.3)';
  g.shadowOffsetY = 2;
  g.shadowBlur = 3;
  g.drawImage(bunImg[2], 1, 24, 38, 27);
  g.drawImage(bunImg[4], 23, 24, 38, 27);
  g.drawImage(bunImg[0], 10, 8, 42, 29.8);
  g.restore();
  const s = String(n);
  g.font = '700 13px "DM Sans", sans-serif';
  const w = Math.max(24, g.measureText(s).width + 14),
    x = 62 - w,
    y = 33;
  g.fillStyle = '#2B1D14';
  g.beginPath();
  g.roundRect(x + 2, y + 2, w, 21, 10.5);
  g.fill();
  g.fillStyle = '#FFB43F';
  g.strokeStyle = '#2B1D14';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(x, y, w, 21, 10.5);
  g.fill();
  g.stroke();
  g.fillStyle = '#2B1D14';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(s, x + w / 2, y + 11);
  return g.getImageData(0, 0, c.width, c.height);
};

const tegnSpoeg = (b, s, valgt) => {
  const [c, g] = lærred(60, 54);
  g.globalAlpha = valgt ? 0.85 : 0.6;
  g.drawImage(bunImg[b - 1], 1, 17, 46, 32.6);
  g.globalAlpha = 1;
  g.beginPath();
  g.ellipse(24, 33.5, 23, 16.5, 0, 0, Math.PI * 2);
  g.strokeStyle = '#FFF9EE';
  g.lineWidth = 3.4;
  g.stroke();
  g.setLineDash([3.5, 2.5]);
  g.strokeStyle = '#2B1D14';
  g.lineWidth = 1.6;
  g.stroke();
  g.setLineDash([]);
  g.font = '700 12px "DM Sans", sans-serif';
  const w = Math.max(24, g.measureText(s).width + 14),
    x = 57 - w,
    y = 2;
  g.fillStyle = '#2B1D14';
  g.beginPath();
  g.roundRect(x + 2, y + 2, w, 20, 10);
  g.fill();
  g.fillStyle = '#FFB43F';
  g.strokeStyle = '#2B1D14';
  g.lineWidth = 2;
  g.setLineDash([3, 2]);
  g.beginPath();
  g.roundRect(x, y, w, 20, 10);
  g.fill();
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = '#2B1D14';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(s, x + w / 2, y + 10.5);
  return g.getImageData(0, 0, c.width, c.height);
};

const TOG =
  'M8 4h8a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM5 11h14M8.5 20.5 10 17M15.5 20.5 14 17';
const togSti = new Path2D(TOG);
const tegnStation = kode => {
  const valgt = kode.endsWith('!'),
    t = valgt ? kode.slice(0, -1) : kode;
  const r = 8,
    trin = 13;
  const [c, g] = lærred(2 * r + (t.length - 1) * trin + 4, 2 * r + 4);
  for (let k = 0; k < t.length; k++) {
    const x = 1 + r + k * trin,
      y = 1 + r;
    g.fillStyle = '#2B1D14';
    g.beginPath();
    g.arc(x + 1.5, y + 1.5, r - 0.5, 0, 7);
    g.fill();
    g.fillStyle = valgt ? '#FFB43F' : '#FFF9EE';
    g.strokeStyle = '#2B1D14';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(x, y, r - 0.8, 0, 7);
    g.fill();
    g.stroke();
    if (t[k] === 'T') {
      g.save();
      g.translate(x - 5.4, y - 5.5);
      g.scale(0.45, 0.45);
      g.lineWidth = 2.8;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.stroke(togSti);
      g.restore();
    } else {
      g.fillStyle = '#2B1D14';
      g.font = '700 10px "DM Sans", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(t[k], x, y + 0.6);
    }
  }
  return g.getImageData(0, 0, c.width, c.height);
};

const tilfaeldig = frø => () => (frø = (frø * 16807) % 2147483647) / 2147483647;
const rundt = (S, tegn) => {
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) tegn(dx, dy);
};
const tegnPapir = nat => {
  const S = 256,
    [c, g] = lærred(S, S),
    r = tilfaeldig(7);
  const blæk = nat ? '237,239,250' : '107,90,76';
  for (let k = 0; k < 7; k++) {
    const x = r() * S,
      y = r() * S,
      rad = 30 + r() * 50,
      a = (nat ? 0.012 : 0.022) * (0.5 + r());
    rundt(S, (dx, dy) => {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      gr.addColorStop(0, `rgba(${blæk},${a})`);
      gr.addColorStop(1, `rgba(${blæk},0)`);
      g.fillStyle = gr;
      g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    });
  }
  for (let k = 0; k < 2600; k++) {
    const x = r() * S,
      y = r() * S,
      w = 0.4 + r() * 0.8,
      a = (nat ? 0.025 : 0.04) + r() * (nat ? 0.035 : 0.06);
    g.fillStyle = `rgba(${blæk},${a})`;
    rundt(S, (dx, dy) => g.fillRect(x + dx, y + dy, w, w));
  }
  g.lineCap = 'round';
  g.lineWidth = 0.45;
  for (let k = 0; k < 40; k++) {
    const x = r() * S,
      y = r() * S,
      v = r() * Math.PI,
      l = 4 + r() * 9,
      b = (r() - 0.5) * 4,
      a = (nat ? 0.04 : 0.07) * (0.6 + r() * 0.8);
    const ex = Math.cos(v) * l,
      ey = Math.sin(v) * l;
    g.strokeStyle = `rgba(${blæk},${a})`;
    rundt(S, (dx, dy) => {
      g.beginPath();
      g.moveTo(x + dx, y + dy);
      g.quadraticCurveTo(
        x + dx + ex / 2 - (ey * b) / l,
        y + dy + ey / 2 + (ex * b) / l,
        x + dx + ex,
        y + dy + ey,
      );
      g.stroke();
    });
  }
  return g.getImageData(0, 0, c.width, c.height);
};
const tegnSkrav = nat => {
  const S = 48,
    [c, g] = lærred(S, S),
    r = tilfaeldig(11);
  const blæk = nat ? '157,186,136' : '104,136,64';
  g.lineCap = 'round';
  for (let k = 0; k < S; k += 6) {
    let t = r() * 4;
    while (t < S) {
      const l = 7 + r() * 16,
        e = Math.min(S, t + l),
        a = (nat ? 0.13 : 0.26) + r() * (nat ? 0.1 : 0.14);
      g.strokeStyle = `rgba(${blæk},${a})`;
      g.lineWidth = 0.7 + r() * 0.35;
      rundt(S, (dx, dy) => {
        g.beginPath();
        g.moveTo(t + dx, t + k + dy);
        g.lineTo(e + dx, e + k + dy);
        g.stroke();
      });
      t = e + 1.5 + r() * 3;
    }
  }
  return g.getImageData(0, 0, c.width, c.height);
};

const ramme = liste =>
  liste.reduce(
    (b, p) => [
      [Math.min(b[0][0], p.lon), Math.min(b[0][1], p.lat)],
      [Math.max(b[1][0], p.lon), Math.max(b[1][1], p.lat)],
    ],
    [
      [180, 90],
      [-180, -90],
    ],
  );
const KBH = [
  [12.515, 55.655],
  [12.61, 55.715],
];
const ALT = ramme(steder);
const pad = () =>
  smal.matches
    ? { top: 90, bottom: 110, left: 30, right: 30 }
    : { top: 110, bottom: 100, left: 60, right: 60 };

const kilde = (navn, min, max) => ({
  type: 'vector',
  tiles: [`pmt://${navn}/{z}/{x}/{y}`],
  minzoom: min,
  maxzoom: max,
});
const PIN = ['concat', 'p', ['get', 'b'], ':', ['get', 's'], ['case', ['has', 'f'], '*', '']];
const TOM = { type: 'FeatureCollection', features: [] };
const stPunkter = {
  type: 'FeatureCollection',
  features: stationer.map((s, j) => ({
    type: 'Feature',
    id: j,
    geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
    properties: { j, t: s.typer, navn: s.navn },
  })),
};
const stLag = tema => {
  const [c, c2, h] =
    tema === 'nat' ? ['#A3ABCF', '#EDEFFA', '#1B2440'] : ['#6B5A4C', '#2B1D14', '#F9F3E8'];
  const tekst = { 'text-font': ['Noto Sans Medium'], 'text-optional': true, 'text-max-width': 8 };
  return [
    {
      id: 'stationer',
      type: 'symbol',
      source: 'stationer',
      minzoom: 14,
      layout: {
        ...tekst,
        'icon-image': ['concat', 't', ['get', 't']],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.85, 17, 1.1],
        'text-field': ['step', ['zoom'], '', 15, ['get', 'navn']],
        'text-size': 11,
        'text-anchor': 'top',
        'text-offset': [0, 0.95],
      },
      paint: { 'text-color': c, 'text-halo-color': h, 'text-halo-width': 1.4 },
    },
    {
      id: 'valgt-st',
      type: 'symbol',
      source: 'stationer',
      filter: ['==', ['get', 'j'], -1],
      layout: {
        ...tekst,
        'icon-image': ['concat', 't', ['get', 't'], '!'],
        'icon-size': 1.15,
        'icon-allow-overlap': true,
        'text-field': ['get', 'navn'],
        'text-size': 12,
        'text-variable-anchor': ['top', 'bottom', 'right', 'left'],
        'text-radial-offset': 1.1,
      },
      paint: { 'text-color': c2, 'text-halo-color': h, 'text-halo-width': 1.6 },
    },
  ];
};
const stil = tema => ({
  version: 8,
  glyphs: `${location.origin}/kort/fonts/{fontstack}/{range}.pbf`,
  sources: {
    verden: kilde('verden', 0, 5),
    region: kilde('region', 6, 10),
    detalje: kilde('detalje', 11, 14),
    steder: {
      type: 'geojson',
      data: punkter,
      cluster: true,
      clusterRadius: 42,
      clusterMaxZoom: 13,
    },
    stationer: { type: 'geojson', data: stPunkter },
    kandidater: { type: 'geojson', data: TOM },
  },
  layers: [
    ...lag[tema],
    ...stLag(tema),
    {
      id: 'bunker',
      type: 'symbol',
      source: 'steder',
      filter: ['has', 'point_count'],
      layout: {
        'icon-image': ['concat', 'c', ['to-string', ['get', 'point_count']]],
        'icon-size': 1,
        'icon-allow-overlap': true,
        'icon-anchor': 'center',
      },
    },
    {
      id: 'boller',
      type: 'symbol',
      source: 'steder',
      filter: ['!', ['has', 'point_count']],
      layout: {
        'icon-image': PIN,
        'icon-size': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 12, 0.9, 16, 1.05],
        'icon-allow-overlap': true,
        'icon-anchor': 'bottom',
        'icon-offset': [6, -2],
        'symbol-sort-key': ['get', 'n'],
      },
      paint: { 'icon-opacity': ['case', ['has', 'l'], 0.45, 1] },
    },
    {
      id: 'valgt',
      type: 'symbol',
      source: 'steder',
      filter: ['==', ['get', 'i'], -1],
      layout: {
        'icon-image': PIN,
        'icon-size': 1.35,
        'icon-allow-overlap': true,
        'icon-anchor': 'bottom',
        'icon-offset': [6, -2],
      },
    },
    {
      id: 'spoeg',
      type: 'symbol',
      source: 'kandidater',
      layout: {
        'icon-image': [
          'concat',
          'g',
          ['to-string', ['get', 'b']],
          ':',
          ['get', 'n'],
          ['case', ['==', ['get', 'v'], 1], '!', ''],
        ],
        'icon-size': ['case', ['==', ['get', 'v'], 1], 1.3, 1],
        'icon-allow-overlap': true,
        'icon-anchor': 'bottom',
        'icon-offset': [6, -2],
        'symbol-sort-key': ['get', 'v'],
      },
    },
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
const nulPad = () => {
  const c = map.getContainer();
  map.jumpTo({
    center: map.unproject([c.clientWidth / 2, c.clientHeight / 2]),
    padding: { top: 0, bottom: 0, left: 0, right: 0 },
  });
};

map.setMissingStyleImageResolver(id => {
  if (map.hasImage(id)) return;
  if (id[0] === 'p') {
    const [b, s] = id.slice(1).split(':');
    map.addImage(id, tegnPin(+b, s.replace('*', ''), s.endsWith('*')), { pixelRatio: PR });
  } else if (id[0] === 'c') {
    map.addImage(id, tegnBunke(+id.slice(1)), { pixelRatio: PR });
  } else if (id[0] === 'g') {
    const [b, s] = id.slice(1).split(':');
    map.addImage(id, tegnSpoeg(+b, s.replace('!', ''), s.endsWith('!')), { pixelRatio: PR });
  } else if (id[0] === 't') {
    map.addImage(id, tegnStation(id.slice(1)), { pixelRatio: PR });
  } else if (id[0] === 'm') {
    map.addImage(id, (id.startsWith('mpapir') ? tegnPapir : tegnSkrav)(id.endsWith('nat')), {
      pixelRatio: PR,
    });
  }
});

const ark = $('#sted');
const indhold = $('#sted .indhold');
const listeKnap = $('#liste');
const fin = matchMedia('(hover: hover) and (pointer: fine)');
const stemKnap = $('#stemk'),
  quizKnap = $('#quizk');
const markKnap = () => {
  listeKnap.setAttribute('aria-expanded', String(visning === 'liste'));
  stemKnap.setAttribute('aria-expanded', String(visning === 'stem' || visning === 'kandidat'));
  quizKnap.setAttribute('aria-expanded', String(visning === 'quiz'));
};
let aktiv = -1,
  visning = '',
  fraListe = false,
  listeTop = 0;
const kr = v => `${Math.round(v)} kr.`;
const tal = v => v.toFixed(1).replace('.', ',');
const dato = s =>
  new Date(`${s}T12:00:00`).toLocaleDateString('da-DK', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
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
const og = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} og ${a.at(-1)}` : a[0]);
const afst = m =>
  m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
const skilt = typer => {
  const w = el('span', 'skilt');
  w.setAttribute('aria-hidden', 'true');
  for (const k of typer) {
    const i = el('i', null, k === 'T' ? null : k);
    if (k === 'T') i.append(ikon(TOG));
    w.append(i);
  }
  return w;
};

const prikker = v => {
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

const RAEKKER = [
  ['bolle', 'Bollen'],
  ['ost', 'Osten'],
  ['smor', 'Smørret'],
  ['kaffe', 'Kaffen'],
  ['sodt', 'Det søde'],
];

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
  const ven = el('div', 'kol'),
    hoj = el('div', 'kol');
  ven.append(top);
  const dl = el('dl', 'karakterer');
  for (const [k, navn] of RAEKKER) {
    if (v[k] == null) continue;
    const r = el('div');
    const dd = el('dd');
    dd.append(prikker(v[k]), el('span', 'v', String(v[k]).replace('.', ',')));
    r.append(el('dt', null, navn), dd);
    dl.append(r);
  }
  ven.append(dl);
  const fakta = el('ul', 'fakta');
  if (v.pris != null) fakta.append(el('li', null, `Bolle med ost: ${kr(v.pris)}`));
  if (v.prisKit != null) fakta.append(el('li', null, `Med kaffe og sødt: ${kr(v.prisKit)}`));
  if (v.ostetype) fakta.append(el('li', null, `Osten: ${v.ostetype}`));
  if (fakta.children.length) hoj.append(fakta);
  if (v.link) {
    const a = el('a', 'ig', forst ? 'Se anmeldelsen på Instagram' : 'Se den anmeldelse');
    a.href = v.link;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    hoj.append(a);
  }
  f.append(ven, hoj);
  return f;
};

const velg = i => {
  const j = i >= 0 && steder[i].st ? steder[i].st[0] : -1;
  map.setFilter('valgt', ['==', ['get', 'i'], i]);
  map.setFilter('boller', ['all', ['!', ['has', 'point_count']], ['!=', ['get', 'i'], i]]);
  map.setFilter('valgt-st', ['==', ['get', 'j'], j]);
  map.setFilter('stationer', ['!=', ['get', 'j'], j]);
};

const APPLE = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
const ud = (cls, tekst, href) => {
  const a = el('a', cls, tekst);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
};
const DEL = ['M12 3.5v11', 'M8 7.5l4-4 4 4', 'M8.5 10.5H6v9.5h12v-9.5h-2.5'];
const del = async (i, knap) => {
  const p = steder[i],
    s = p.besog[0].bmo,
    url = `${location.origin}/kort/#${SLUG[i]}`;
  if (navigator.share) {
    try {
      await navigator.share({
        title: p.navn,
        text: `${p.navn}, ${p.by}: ${s != null ? `BMO-score ${tal(s)} på Bollekortet` : 'på Bollekortet'}`,
        url,
      });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
  } catch (e) {
    return;
  }
  knap.classList.add('ok');
  setTimeout(() => knap.classList.remove('ok'), 1800);
};
const delKnap = (i, tekst) => {
  const b = el('button', tekst ? 'ig del' : 'del rund');
  b.type = 'button';
  b.append(ikon(...DEL));
  if (tekst) b.append('Del');
  else b.setAttribute('aria-label', 'Del');
  b.addEventListener('click', () => del(i, b));
  return b;
};
const adresse = i => {
  if (!inde)
    history.replaceState(
      history.state,
      '',
      i >= 0 ? `#${SLUG[i]}` : location.pathname + location.search,
    );
};
const stLinje = p => {
  const s = stationer[p.st[0]];
  const st = el('p', 'st');
  st.append(
    el('span', 'sr', `Nærmeste station, ${og([...s.typer].map(k => TYPER[k]))}: `),
    skilt(s.typer),
    `${s.navn}, ${afst(p.st[1])}`,
  );
  return st;
};
const folketLinje = p =>
  el(
    'p',
    'folket-linje',
    `Folket valgte den i ${mdr(p.folket[0])} ${p.folket[0].slice(0, 4)} med ${stemmer(p.folket[1])}`,
  );
const fuldt = paa => {
  if (!smal.matches || visning !== 'sted' || ark.classList.contains('kort-ind') !== paa) return;
  const a = ark.offsetHeight;
  ark.classList.toggle('kort-ind', !paa);
  indhold.scrollTop = 0;
  const b = ark.offsetHeight;
  if (!ro.matches && Math.abs(a - b) > 1)
    ark.animate(
      { height: [`${a}px`, `${b}px`] },
      { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1)' },
    );
};

const aabnArk = () => {
  ark.hidden = false;
  requestAnimationFrame(() => ark.classList.add('ind'));
};

const aabnSted = (i, flyt = true, tast = false) => {
  const p = steder[i],
    fraQ = visning === 'quiz';
  if (visning === 'liste') {
    listeTop = indhold.scrollTop;
    fraListe = true;
  }
  visning = 'sted';
  aktiv = i;
  velg(i);
  ryddStem();
  ark.classList.remove('som-liste');
  markKnap();
  const v0 = p.besog[0];
  const hoved = el('header');
  const img = el('img');
  img.src = `../assets/bun-${p.bun}.svg`;
  img.alt = '';
  img.width = 56;
  img.height = 56;
  const t = el('div');
  if (p.lukket) t.append(el('span', 'lukket-skilt', 'Lukket'));
  t.append(el('h2', null, p.navn), el('p', 'sub', `${p.by}, besøgt ${dato(v0.dato)}`));
  if (p.st) t.append(stLinje(p));
  if (p.folket) t.append(folketLinje(p));
  if (!p.lukket) t.append(tider(p));
  hoved.append(img, t);
  const dele = [hoved, ...p.besog.map((v, k) => visit(v, k === 0))];
  const rute = APPLE
    ? `https://maps.apple.com/?daddr=${p.lat},${p.lon}`
    : `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`;
  const mere = el('div', 'mere');
  for (const [tekst, href] of [
    ['Vis rute', rute],
    ['Hjemmeside', p.web],
    ['Se menu', p.menu],
  ])
    if (href && !p.lukket) mere.append(ud('ig', tekst, href));
  mere.append(delKnap(i, true));
  if (!p.lukket) mere.prepend(bedomKnap(i));
  dele[1].lastChild.append(el('p', 'folk-linje'), mere);
  const kort = el('div', 'kort');
  const kt = el('div', 'kort-top');
  const score = el('b', 'kort-score');
  score.append(el('span', 'sr', 'BMO-score '), v0.bmo != null ? tal(v0.bmo) : '?');
  const kn = el('div');
  if (p.lukket) kn.append(el('span', 'lukket-skilt', 'Lukket'));
  kn.append(el('h2', null, p.navn), el('p', 'sub', p.by));
  if (p.folket) kn.append(folketLinje(p));
  if (p.st) kn.append(stLinje(p));
  if (v0.pris != null) kn.append(el('p', 'kort-pris', `Bolle med ost: ${kr(v0.pris)}`));
  const s0 = aabent(p);
  if (s0) kn.append(el('p', `aab ${s0.aaben ? 'ja' : 'nej'}`, aabenTekst(s0)));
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
    b.addEventListener('click', e => visListe(e.detail === 0 ? i : null));
    dele.unshift(b);
  } else if (fraQ) {
    const b = el('button', 'tilbage');
    b.type = 'button';
    b.append(ikon('M14.5 6 8.5 12l6 6'), 'Din bolle');
    b.addEventListener('click', e => qRes(qVist, e.detail === 0));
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
  if (flyt) flyvTil(p, flyt);
};
const flyvTil = (p, flyt) => {
  const r = ark.getBoundingClientRect();
  const top = smal.matches ? $('.top').getBoundingClientRect().bottom + 8 : 0;
  const bund = smal.matches
    ? Math.min(
        parseFloat(getComputedStyle(ark).bottom) + ark.offsetHeight + 8,
        innerHeight - top - 80,
      )
    : 0;
  map[flyt === 'fly' ? 'flyTo' : 'easeTo']({
    center: [p.lon, p.lat],
    zoom: Math.max(map.getZoom(), 14.5),
    padding: { top, bottom: bund, left: smal.matches ? 0 : r.width + 24, right: 0 },
    duration: ro.matches ? 0 : flyt === 'fly' ? 1800 : 700,
  });
};

const luk = () => {
  if (!visning) return;
  if (visning === 'liste') listeTop = indhold.scrollTop;
  visning = '';
  fraListe = false;
  ryddStem();
  if (aktiv >= 0) {
    aktiv = -1;
    velg(-1);
  }
  markKnap();
  adresse(-1);
  ark.classList.remove('ind');
  const done = () => {
    if (!visning) ark.hidden = true;
  };
  if (ro.matches) done();
  else setTimeout(done, smal.matches ? 560 : 320);
  map.easeTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: ro.matches ? 0 : 400 });
};

const API = '/api/bedom.php';
const KRAEV = { bolle: true, ost: true, smor: true, kaffe: false, sodt: false };
let folk = null,
  folkT = 0,
  folkFra = 5;
const opgaver = {};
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
    e = [...crypto.getRandomValues(new Uint8Array(32))]
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    lager('bmo-enhed', e);
  }
  return e;
};
const hentFolk = async () => {
  if (folk && Date.now() - folkT < 60000) return folk;
  try {
    const r = await fetch(API, { cache: 'no-store' });
    if (r.ok) {
      const j = await r.json();
      folk = j.steder || {};
      folkFra = j.fra || folkFra;
      folkT = Date.now();
    }
  } catch (e) {}
  return folk || {};
};
const folkTekst = (f, kort) =>
  !f || !f[0]
    ? 'Ikke bedømt af community'
    : f[1] == null
      ? `${f[0]} har bedømt. Folkets score vises fra ${folkFra}.`
      : kort
        ? `Folkets score ${tal(f[1])} (${f[0]})`
        : `Folkets score ${tal(f[1])} fra ${f[0]} bedømmelser`;
const visFolk = async i => {
  const data = await hentFolk();
  if (aktiv !== i) return;
  const p = steder[i],
    f = data[p.slug],
    m = mine()[p.slug];
  for (const e of indhold.querySelectorAll('.kort-folk, .folk-linje')) {
    e.hidden = Boolean(p.lukket && !f?.[0]);
    e.textContent =
      folkTekst(f, e.classList.contains('kort-folk')) + (m ? `. Din: ${tal(m.bmo)}` : '');
  }
};
const enc = new TextEncoder();
const nul = h => {
  let z = 0;
  for (const b of h) {
    if (b) return z + Math.clz32(b) - 24;
    z += 8;
  }
  return z;
};
const arbejd = async (c, bits) => {
  for (let n = 0; n < 4294967296; n += 256) {
    const hs = await Promise.all(
      Array.from({ length: 256 }, (_, k) =>
        crypto.subtle.digest('SHA-256', enc.encode(`${c}:${n + k}`)),
      ),
    );
    const k = hs.findIndex(h => nul(new Uint8Array(h)) >= bits);
    if (k >= 0) return n + k;
  }
  throw Object.assign(new Error('arbejde'), { kode: 'arbejde' });
};
const post = async (body, url = API) => {
  let r;
  try {
    r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw Object.assign(new Error('net'), { kode: 'net' });
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'net'), { kode: j.error || 'net' });
  return j;
};
const nyOpgave = (url = API) => {
  const o = (opgaver[url] = post({ action: 'start' }, url).then(async r => {
    const t = Date.now();
    return { c: r.c, n: await arbejd(r.c, r.bits), t };
  }));
  o.catch(() => {
    if (opgaver[url] === o) opgaver[url] = null;
  });
  return o;
};
const indsend = async (body, url = API) => {
  for (let f = 0; f < 3; f++) {
    const o = await (opgaver[url] || nyOpgave(url)).catch(() => nyOpgave(url));
    if (Date.now() - o.t > 25 * 60000) {
      opgaver[url] = null;
      continue;
    }
    const vent = 4200 - (Date.now() - o.t);
    if (vent > 0) await new Promise(r => setTimeout(r, vent));
    try {
      const svar = await post({ ...body, c: o.c, n: o.n }, url);
      opgaver[url] = null;
      return svar;
    } catch (e) {
      if (e.kode === 'tid') {
        await new Promise(r => setTimeout(r, 4200 - ((Date.now() - o.t) % 4200)));
        continue;
      }
      opgaver[url] = null;
      if (e.kode !== 'token' && e.kode !== 'arbejde') throw e;
    }
  }
  throw Object.assign(new Error('net'), { kode: 'net' });
};
const BESKED = {
  rate: 'Du har bedømt mange boller på kort tid. Prøv igen senere.',
  igen: 'Stedet er allerede bedømt fra dit netværk for nylig.',
  travlt: 'Der er kommet usædvanligt mange bedømmelser i dag. Prøv igen i morgen.',
  lukket: 'Stedet er lukket.',
};
const bmoAf = k => {
  const t = [k.bolle, k.ost, k.smor],
    x = 2 * (3 * k.bolle + 2 * k.ost + k.smor) - (Math.max(...t) - Math.min(...t));
  return Math.floor((10 * x + 6) / 12) / 10;
};
const kitAf = k => {
  if (k.kaffe == null || k.sodt == null) return null;
  const t = [k.bolle, k.ost, k.smor, k.kaffe, k.sodt],
    y =
      2 * (3 * k.bolle + 2 * k.ost + 2 * k.sodt + k.smor + k.kaffe) -
      (Math.max(...t) - Math.min(...t));
  return Math.floor((10 * y + 9) / 18) / 10;
};
const glid = fn => {
  const a = smal.matches ? ark.offsetHeight : 0;
  fn();
  indhold.scrollTop = 0;
  if (!smal.matches || ro.matches) return;
  const b = ark.offsetHeight;
  if (Math.abs(a - b) > 1)
    ark.animate(
      { height: [`${a}px`, `${b}px`] },
      { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1)' },
    );
};
const tilbageTil = i => {
  const b = el('button', 'tilbage');
  b.type = 'button';
  b.append(ikon('M14.5 6 8.5 12l6 6'), steder[i].navn);
  b.addEventListener('click', () => aabnSted(i, false));
  return b;
};
const bedomKnap = i => {
  const b = el('button', 'ig bedom-knap', 'Bedøm');
  b.type = 'button';
  b.addEventListener('click', e => bedom(i, e.detail === 0));
  return b;
};
const scoreRad = titel => {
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
  const p = steder[i],
    min = mine()[p.slug];
  visning = 'bedom';
  if (!opgaver[API]) nyOpgave();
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
  Object.assign(pris, {
    type: 'number',
    inputMode: 'numeric',
    min: '5',
    max: '250',
    step: '1',
    placeholder: 'kr.',
  });
  if (min?.pris) pris.value = String(min.pris);
  prisLab.append(pris);
  const send = el('button', 'ig send', min ? 'Opdatér bedømmelse' : 'Send bedømmelse');
  send.type = 'submit';
  const status = el('p', 'status');
  status.setAttribute('aria-live', 'polite');
  const fint = el(
    'p',
    'fint',
    'Anonymt: intet navn, intet login og ingen cookies. Vi tjekker ikke, om du har købt bollen. Hver browser tæller én gang pr. sted, en ny bedømmelse erstatter den gamle, og der kan kun komme få nye fra samme netværk. En lille regneopgave i din browser holder robotter ude. ',
  );
  const mere = el('a', null, 'Læs mere');
  mere.href = '/#privatliv';
  mere.target = '_top';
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
    const k = laes(),
      klar = Boolean(k.bolle && k.ost && k.smor);
    send.disabled = !klar;
    live.stor.textContent = klar ? tal(bmoAf(k)) : '–';
    live.lille.textContent = klar ? 'ud af 6' : 'Vælg bolle, ost og smør';
    const kit = klar ? kitAf(k) : null;
    live.kit.hidden = kit == null;
    if (kit != null)
      live.kit.replaceChildren(
        el('strong', null, tal(kit)),
        el('small', null, 'med kaffe og sødt'),
      );
  };
  form.addEventListener('change', opdater);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const k = laes();
    if (!k.bolle || !k.ost || !k.smor || send.disabled) return;
    const kroner = pris.value.trim() ? Math.round(Number(pris.value)) : null;
    if (kroner != null && !(kroner >= 5 && kroner <= 250)) {
      status.textContent = 'Skriv en pris mellem 5 og 250 kr.';
      pris.focus();
      return;
    }
    send.disabled = true;
    send.textContent = 'Sender…';
    status.textContent = '';
    try {
      const svar = await indsend({
        action: 'bedom',
        enhed: enhed(),
        sted: p.slug,
        k,
        pris: kroner,
      });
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
    indhold.replaceChildren(
      tilbageTil(i),
      h,
      el('p', 'sub', `${p.navn}, ${p.by}. Giv hver del 1 til 6.`),
      form,
    );
  });
  opdater();
  if (tast) h.focus({ preventScroll: true });
};
const tak = (i, svar) => {
  const p = steder[i],
    v0 = p.besog[0];
  const h = el('h2', null, 'Tak!');
  h.tabIndex = -1;
  const r = scoreRad('Din BMO-score');
  r.stor.textContent = tal(svar.bmo);
  r.lille.textContent = 'ud af 6';
  if (svar.kit != null) {
    r.kit.hidden = false;
    r.kit.append(el('strong', null, tal(svar.kit)), el('small', null, 'med kaffe og sødt'));
  }
  const fakta = el('ul', 'fakta');
  if (v0.bmo != null) fakta.append(el('li', null, `Bolle med Ost gav ${tal(v0.bmo)}`));
  fakta.append(el('li', null, folkTekst(svar.folk, false)));
  const kn = el('div', 'tak-knapper');
  const ret = el('button', 'ig', 'Ret');
  ret.type = 'button';
  ret.addEventListener('click', e => bedom(i, e.detail === 0));
  const tilbage = el('button', 'ig alt', 'Tilbage til stedet');
  tilbage.type = 'button';
  tilbage.addEventListener('click', () => aabnSted(i, false));
  const slet = el('button', 'ryd', 'Slet min bedømmelse');
  slet.type = 'button';
  const status = el('p', 'status');
  status.setAttribute('aria-live', 'polite');
  slet.addEventListener('click', async () => {
    if (!slet.dataset.sikker) {
      slet.dataset.sikker = '1';
      slet.textContent = 'Tryk igen for at slette';
      return;
    }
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

const ren = s =>
  s
    .toLocaleLowerCase('da')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o');
const SLUG = steder.map(p => p.slug);
const orden = steder
  .map((_, i) => i)
  .sort(
    (a, b) =>
      (steder[a].lukket ?? 0) - (steder[b].lukket ?? 0) ||
      (steder[b].besog[0].bmo ?? -1) - (steder[a].besog[0].bmo ?? -1) ||
      steder[a].navn.localeCompare(steder[b].navn, 'da'),
  );
let stemUnder = null,
  listeEl = null,
  soeg = null,
  antal = null,
  ryd = null,
  alle = null,
  rader = [],
  raekke = [],
  mig = null,
  prik = null;
const meter = (a, b) => {
  const r = Math.PI / 180,
    h =
      Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
      Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
};
const langt = m => (m < 100000 ? afst(m) : `${Math.round(m / 1000).toLocaleString('da')} km`);
const BYDELE = [
  'Nørrebro',
  'Østerbro',
  'Indre by',
  'Frederiksberg',
  'Amager',
  'Vesterbro',
  'Nordvest',
];
const omraade = p =>
  BYDELE.includes(p.by)
    ? p.by
    : meter(p, { lat: 55.676, lon: 12.568 }) < 15000
      ? 'Resten af KBH'
      : p.by === 'Aarhus'
        ? 'Aarhus'
        : p.lat > 54.5 && p.lat < 57.8 && p.lon > 8 && p.lon < 15.2
          ? 'Resten af Danmark'
          : 'Udlandet';
const KLOK = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Copenhagen',
  weekday: 'short',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});
const UGE = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAGNAVN = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];
const NU_ORD = ['abent', 'aben', 'aaben', 'aabent', 'abne', 'aabne'];
const nu = () => {
  const d = Object.fromEntries(KLOK.formatToParts(new Date()).map(x => [x.type, x.value]));
  return { dag: UGE.indexOf(d.weekday), min: +d.hour * 60 + +d.minute };
};
const hm = m => `${Math.floor(m / 60) % 24 || (m ? 24 : 0)}.${String(m % 60).padStart(2, '0')}`;
const kl = m =>
  m % 1440 === 0 && m
    ? 'midnat'
    : `kl. ${Math.floor(m / 60) % 24}${m % 60 ? `.${String(m % 60).padStart(2, '0')}` : ''}`;
const aabent = (p, n = nu()) => {
  if (p.lukket || !p.t) return null;
  for (const [d, skub] of [
    [n.dag, 0],
    [(n.dag + 6) % 7, 1440],
  ])
    for (const [a, b] of p.t[d])
      if (n.min + skub >= a && n.min + skub < b) return { aaben: true, til: b };
  for (let k = 0; k < 7; k++) {
    const fra = p.t[(n.dag + k) % 7]
      .map(v => v[0])
      .filter(a => k || a > n.min)
      .sort((x, y) => x - y)[0];
    if (fra != null) return { aaben: false, k, dag: (n.dag + k) % 7, fra };
  }
  return { aaben: false };
};
const aabenTekst = (s, kort) => {
  if (kort) return !s ? 'åbningstider ukendt' : s.aaben ? `åbent til ${kl(s.til)}` : 'lukket nu';
  if (!s) return 'Åbningstider ukendt';
  if (s.aaben) return `Åbent nu, til ${kl(s.til)}`;
  if (s.fra == null) return 'Lukket';
  return `Lukket, åbner ${s.k === 0 ? '' : s.k === 1 ? 'i morgen ' : `${DAGNAVN[s.dag]} `}${kl(s.fra)}`;
};
const tider = p => {
  const s = aabent(p);
  if (!s) return el('p', 'aab', 'Åbningstider ukendt');
  const d = el('details', 'aab');
  d.append(el('summary', s.aaben ? 'ja' : 'nej', aabenTekst(s)));
  const ul = el('ul'),
    idag = nu().dag;
  p.t.forEach((iv, k) => {
    const li = el('li', k === idag ? 'idag' : null);
    li.append(
      el('span', null, DAGNAVN[k][0].toUpperCase() + DAGNAVN[k].slice(1)),
      el('span', null, iv.length ? iv.map(([a, b]) => `${hm(a)}-${hm(b)}`).join(', ') : 'Lukket'),
    );
    ul.append(li);
  });
  d.append(ul, el('small', null, 'Fra OpenStreetMap. Helligdage kan afvige.'));
  return d;
};
const NAER = { navn: 'Nær mig' };
const AABENT = { navn: 'Åbent nu', test: p => !p.lukket && aabent(p)?.aaben !== false };
const underlinje = tid => {
  const n = nu();
  for (const r of rader) {
    const p = steder[r.i];
    r.sub.textContent = [
      p.by,
      p.lukket ? 'lukket' : tid ? aabenTekst(aabent(p, n), true) : '',
      mig ? langt(r.d) : '',
    ]
      .filter(Boolean)
      .join(', ');
  }
};
const CHIPS = [
  NAER,
  AABENT,
  { navn: 'Score 5+', test: p => p.besog[0].bmo >= 5 },
  { navn: 'Under 35 kr.', test: p => p.besog[0].pris != null && p.besog[0].pris < 35 },
  ...[...BYDELE, 'Resten af KBH', 'Aarhus', 'Resten af Danmark', 'Udlandet'].map(n => ({
    navn: n,
    gruppe: 'sted',
    test: p => omraade(p) === n,
  })),
  ...[
    ['Vesterhavsost', 'vesterhavsost'],
    ['Gammel knas', 'gammel knas'],
    ['Danbo', 'danbo'],
    ['Comté', 'comte'],
  ].map(([n, k]) => ({
    navn: n,
    gruppe: 'ost',
    test: p => p.besog.some(v => ren(v.ostetype || '').includes(k)),
  })),
];
const valgte = new Set();
const filtrer = flyt => {
  const alleOrd = ren(soeg.value).split(/\s+/).filter(Boolean),
    nuOrd = alleOrd.some(w => NU_ORD.includes(w)),
    ord = alleOrd.filter(w => !NU_ORD.includes(w) && !(nuOrd && w === 'nu'));
  const aktive = CHIPS.filter(c => c.test && valgte.has(c));
  const vis = new Set();
  for (const r of rader) {
    const p = steder[r.i];
    r.li.hidden = !(
      ord.every(w => r.tekst.includes(w)) &&
      aktive.every(c => c.test(p)) &&
      !(nuOrd && !AABENT.test(p)) &&
      !(mig && p.lukket)
    );
    if (!r.li.hidden) vis.add(r.i);
  }
  const n = vis.size;
  underlinje(nuOrd || valgte.has(AABENT));
  antal.textContent =
    !alleOrd.length && !aktive.length
      ? mig
        ? 'Nærmeste først'
        : 'Højeste BMO-score først'
      : n
        ? `${n} ${n === 1 ? 'sted' : 'steder'}`
        : 'Ingen steder fundet';
  ryd.hidden = !valgte.size;
  listeKnap.classList.toggle('filter', n < steder.length);
  map
    .getSource('steder')
    ?.setData(
      n === steder.length
        ? punkter
        : { ...punkter, features: punkter.features.filter(f => vis.has(f.properties.i)) },
    );
  indhold.scrollTop = 0;
  if (!flyt || !n) return;
  const r = ark.getBoundingClientRect(),
    kant = { ...pad(), left: smal.matches ? pad().left : r.width + 48 };
  if (mig && !aktive.length && !ord.length)
    map.easeTo({
      center: [mig.lon, mig.lat],
      zoom: Math.max(map.getZoom(), 13.5),
      padding: { top: 0, bottom: 0, left: smal.matches ? 0 : r.width + 24, right: 0 },
      duration: ro.matches ? 0 : 900,
    });
  else {
    nulPad();
    map.fitBounds(ramme([...vis].map(i => steder[i])), {
      padding: kant,
      maxZoom: 15,
      duration: ro.matches ? 0 : 900,
    });
  }
};
const sorter = () => {
  raekke = mig ? [...rader].sort((a, b) => a.d - b.d) : rader;
  alle.append(...raekke.map(r => r.li));
  underlinje(valgte.has(AABENT));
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
  navigator.geolocation.getCurrentPosition(
    pos => {
      knap.classList.remove('vent');
      mig = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      for (const r of rader) r.d = meter(mig, steder[r.i]);
      valgte.add(NAER);
      knap.setAttribute('aria-pressed', 'true');
      if (!prik) prik = new Marker({ element: el('div', 'mig') });
      prik.setLngLat([mig.lon, mig.lat]).addTo(map);
      sorter();
      filtrer(true);
    },
    () => {
      knap.classList.remove('vent');
      antal.textContent = 'Din placering kunne ikke findes';
    },
    { maximumAge: 300000, timeout: 12000 },
  );
};
const lavListe = () => {
  listeEl = el('div', 'liste');
  const top = el('div', 'soeg');
  new ResizeObserver(() => {
    if (top.isConnected) indhold.style.setProperty('--kop', `${top.offsetHeight}px`);
  }).observe(top);
  const felt = el('label', 'felt');
  soeg = el('input');
  Object.assign(soeg, {
    type: 'search',
    placeholder: 'Søg sted, bydel eller station',
    autocomplete: 'off',
    spellcheck: false,
    enterKeyHint: 'search',
  });
  soeg.setAttribute('aria-label', 'Søg blandt stederne');
  felt.append(ikon('M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', 'M15.5 15.5 20 20'), soeg);
  const chips = el('div', 'chips');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Filtre');
  const knapper = CHIPS.map(c => {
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
    knapper.forEach(k => k.setAttribute('aria-pressed', 'false'));
    filtrer(false);
  });
  linje.append(antal, ryd);
  top.append(felt, chips, linje);
  alle = el('ul', 'alle');
  rader = orden.map(i => {
    const p = steder[i];
    const li = el('li');
    const knap = el('button', p.lukket ? 'rad lukket-rad' : 'rad');
    knap.type = 'button';
    const img = el('img');
    img.src = `../assets/bun-${p.bun}.svg`;
    img.alt = '';
    img.width = 44;
    img.height = 31;
    const nv = el('span', 'nv');
    const sub = el('small', null, p.lukket ? `${p.by}, lukket` : p.by);
    nv.append(el('b', null, p.navn), sub);
    const s = p.besog[0].bmo;
    knap.append(img, nv, el('span', 'pt', s != null ? tal(s) : '?'));
    knap.addEventListener('click', e => aabnSted(i, true, e.detail === 0));
    li.append(knap);
    alle.append(li);
    const st = p.st ? stationer[p.st[0]].navn : '';
    return {
      i,
      li,
      knap,
      sub,
      d: 0,
      tekst: ren(
        [p.navn, p.by, st, p.lukket ? 'lukket' : '', ...p.besog.map(v => v.ostetype || '')].join(
          ' ',
        ),
      ),
    };
  });
  raekke = rader;
  soeg.addEventListener('input', () => filtrer(false));
  soeg.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const r = raekke.find(x => !x.li.hidden);
    if (r) aabnSted(r.i, true, true);
  });
  const qInd = el('button', 'quiz-ind');
  qInd.type = 'button';
  const qImg = el('img');
  qImg.src = '../assets/bun-3.svg';
  qImg.alt = '';
  qImg.width = 44;
  qImg.height = 31;
  const qT = el('span', 'nv');
  qT.append(el('b', null, 'Find din bolle'), el('small', null, '6 spørgsmål, én bolle til dig'));
  qInd.append(qImg, qT, ikon('M9.5 6l6 6-6 6'));
  qInd.addEventListener('click', e => quiz(e.detail === 0));
  const sInd = el('button', 'quiz-ind stem-ind');
  sInd.type = 'button';
  const sImg = el('img');
  sImg.src = '../assets/bun-5.svg';
  sImg.alt = '';
  sImg.width = 44;
  sImg.height = 31;
  const sT = el('span', 'nv');
  stemUnder = el('small', null, 'Stem på, hvor BMO skal hen næste gang');
  sT.append(el('b', null, 'Folkets næste bolle'), stemUnder);
  sInd.append(sImg, sT, ikon('M9.5 6l6 6-6 6'));
  sInd.addEventListener('click', e => aabnStem(e.detail === 0));
  listeEl.append(top, qInd, sInd, alle);
};
const visListe = fokus => {
  if (!listeEl) lavListe();
  if (aktiv >= 0) {
    aktiv = -1;
    velg(-1);
  }
  visning = 'liste';
  fraListe = false;
  ryddStem();
  hentStem().then(() => {
    if (stemUnder && stemData)
      stemUnder.textContent = stemData.aaben
        ? `${mdr(stemData.runde, true)}: ${tilbage()}`
        : 'Se, hvem folket valgte';
  });
  ark.classList.remove('kort-ind');
  ark.classList.add('som-liste');
  indhold.replaceChildren(listeEl);
  indhold.scrollTop = listeTop;
  ark.setAttribute('aria-label', 'Alle steder');
  markKnap();
  adresse(-1);
  aabnArk();
  const r = rader.find(x => x.i === fokus);
  if (r && !r.li.hidden) r.knap.focus({ preventScroll: true });
  else if (fokus === 'soeg') soeg.focus({ preventScroll: true });
};
listeKnap.addEventListener('click', () =>
  visning === 'liste' ? luk() : visListe(fin.matches ? 'soeg' : null),
);
stemKnap.addEventListener('click', e => (visning === 'stem' ? luk() : aabnStem(e.detail === 0)));
quizKnap.addEventListener('click', e => (visning === 'quiz' ? luk() : quiz(e.detail === 0)));
let sidst = -1;
$('#held').addEventListener('click', e => {
  const syn = rader.filter(r => !r.li.hidden).map(r => r.i);
  let pulje = (syn.length ? syn : orden).filter(i => !steder[i].lukket && i !== sidst);
  if (mig) {
    const naer = pulje.filter(i => meter(mig, steder[i]) < 3000);
    if (naer.length) pulje = naer;
  }
  const gode = pulje.filter(i => steder[i].besog[0].bmo >= 4.5);
  if (gode.length) pulje = gode;
  if (!pulje.length) return;
  sidst = pulje[Math.floor(Math.random() * pulje.length)];
  if (!ro.matches)
    e.currentTarget
      .querySelector('svg')
      .animate(
        {
          transform: [
            'rotate(0deg) scale(1)',
            'rotate(200deg) scale(1.25)',
            'rotate(360deg) scale(1)',
          ],
        },
        { duration: 650, easing: 'cubic-bezier(.3,1.3,.5,1)' },
      );
  aabnSted(sidst, 'fly');
});

const sv = (tag, a = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const k in a) e.setAttribute(k, a[k]);
  return e;
};
const SPM = [
  {
    k: 'bolle',
    q: 'Hvad skal bollen kunne?',
    svar: [
      ['perfekt', 'Være perfekt. Den er fundamentet'],
      ['holde', 'Holde sammen på osten'],
      ['ligeglad', 'Ingenting, den er bare transport'],
    ],
  },
  {
    k: 'smor',
    q: 'Og smørret?',
    svar: [
      ['tyk', 'Tykt nok til tandaftryk'],
      ['tynd', 'Et tyndt, pænt lag'],
      ['ingen', 'Smør? Det opdager jeg ikke'],
    ],
  },
  {
    k: 'ost',
    q: 'Hvilken ost skal på?',
    svar: [
      ['lagret', 'Lagret og nøddeagtig, som vesterhavsost'],
      ['knas', 'Gammel ost med knas'],
      ['mild', 'Mild og klassisk, som danbo'],
      ['meget', 'Ligeglad, bare der er meget'],
    ],
  },
  {
    k: 'kit',
    q: 'Skal der noget til?',
    svar: [
      ['kit', 'Kaffe og noget sødt. Hele kittet'],
      ['kaffe', 'Bare en kop kaffe'],
      ['nej', 'Nej tak, kun bollen'],
    ],
  },
  {
    k: 'pris',
    q: 'Hvad må den koste?',
    svar: [
      ['30', 'Under 30 kr.'],
      ['40', 'Op til 40 kr.'],
      ['alt', 'Det må den koste'],
    ],
  },
  {
    k: 'hvor',
    q: 'Hvor skal den spises?',
    svar: [
      ['her', 'Lige her, nær mig'],
      ['kbh', 'I København'],
      ['aarhus', 'I Aarhus'],
      ['dk', 'Hvor som helst i Danmark'],
    ],
  },
];
const VAEGT = {
  bolle: { perfekt: 3, holde: 1.2, ligeglad: 0.4 },
  smor: { tyk: 2.5, tynd: 1, ingen: 0.3 },
  ost: { lagret: 2, knas: 2, mild: 2, meget: 3 },
};
const OSTE = {
  lagret: /vesterhav|comte|fyrtarn|ravost|midsommer|havgus|koryfe|hoost|henrykt|sobo/,
  knas: /knas|krystal|cheddar/,
  mild: /danbo|havarti|gouda|klovborg|smorost|emment/,
};
const BOLLETYPER = {
  purist: [
    'Bollepuristen',
    'Du smager forskel på en god og en fantastisk bolle. Bollen er det hele.',
  ],
  smor: ['Smørelskeren', 'Kan man ikke se tandaftryk, er der for lidt smør.'],
  ost: ['Ostehovedet', 'For dig er bollen bare en tallerken til osten.'],
  kit: ['Kittets mester', 'Bolle, kaffe og noget sødt. Det er et måltid, ikke en snack.'],
  spar: ['Sparebollen', 'Den bedste bolle er den, der efterlader råd til en bolle mere.'],
  balance: ['Balancekunstneren', 'Bolle, smør og ost skal spille sammen. Ingen må stjæle showet.'],
};
const BUNFARVE = { perfekt: '#D9944F', holde: '#E0AA72', ligeglad: '#EBC896' };
const OSTFARVE = { lagret: '#F7C548', knas: '#F2A93B', mild: '#FBE38E', meget: '#F7C548' };
let qSvar = {},
  qTrin = 0,
  qMig = null,
  qTop = [],
  qVist = 0,
  qScene = null;
const bolletype = s => {
  if (s.kit === 'kit') return 'kit';
  if (s.pris === '30') return 'spar';
  const e = [
    ['purist', s.bolle === 'perfekt'],
    ['smor', s.smor === 'tyk'],
    ['ost', s.ost === 'meget'],
  ].filter(x => x[1]);
  return e.length === 1 ? e[0][0] : e.length ? 'balance' : 'ost';
};
const tegnBolle = ny => {
  const s = qSvar,
    lag = [];
  const g = (k, ...børn) => {
    const e = sv('g', { 'data-k': k });
    e.append(...børn);
    lag.push(e);
    return e;
  };
  const s2 = a => ({ class: 's', ...a });
  g('skygge', sv('ellipse', { cx: 150, cy: 184, rx: 100, ry: 8, class: 'q-skygge' }));
  if (!s.bolle)
    g(
      'tom',
      sv('path', { d: 'M64 146C66 174 102 180 150 180C198 180 234 174 236 146Z', class: 'q-tom' }),
      sv('path', { d: 'M60 120C60 58 240 58 240 120', class: 'q-tom' }),
    );
  else
    g(
      'bolle',
      sv(
        'path',
        s2({
          d: 'M64 146C66 174 102 180 150 180C198 180 234 174 236 146Z',
          fill: BUNFARVE[s.bolle],
        }),
      ),
    );
  const h = { tyk: 12, tynd: 5, ingen: 0 }[s.smor] ?? 0,
    y0 = 146 - h;
  if (s.smor && h)
    g(
      'smor',
      sv(
        'path',
        s2({
          d: `M62 146L62 ${y0}Q76 ${y0 - 5} 90 ${y0}T118 ${y0}T146 ${y0}T174 ${y0}T202 ${y0}T238 ${y0}L238 146Z`,
          fill: '#FFE7A0',
        }),
      ),
    );
  let top = y0;
  if (s.ost) {
    const c = y0 - 9,
      n = s.ost === 'meget' ? 3 : 1,
      ost = g('ost');
    for (let k = n - 1; k >= 0; k--) {
      const y = c - k * 8,
        dx = [0, 7, -6][k];
      ost.append(
        sv(
          'path',
          s2({
            d: `M${58 + dx} ${y}L${242 + dx} ${y}L${256 + dx} ${y + 20}L${232 + dx} ${y + 9}L${70 + dx} ${y + 9}L${46 + dx} ${y + 22}Z`,
            fill: OSTFARVE[s.ost],
          }),
        ),
      );
    }
    const prik =
      s.ost === 'mild'
        ? [
            [90, 4, 2.6],
            [128, 5, 2.2],
            [176, 4, 2.8],
            [214, 5, 2],
          ]
        : s.ost === 'knas'
          ? [
              [78, 3, 1.6],
              [96, 6, 1.3],
              [121, 4, 1.7],
              [139, 6, 1.2],
              [163, 3, 1.5],
              [188, 6, 1.6],
              [207, 4, 1.3],
              [226, 5, 1.5],
            ]
          : [
              [92, 4, 1.6],
              [134, 5, 1.4],
              [181, 3, 1.6],
              [216, 5, 1.3],
            ];
    for (const [x, dy, r] of prik)
      ost.append(
        sv('circle', {
          cx: x,
          cy: c - (n - 1) * 8 + dy,
          r,
          class: s.ost === 'mild' ? 'q-hul' : 'q-krystal',
        }),
      );
    top = c - (n - 1) * 8;
  }
  if (s.kit) {
    const yb = top - 1,
      bolle = g(
        'top',
        sv(
          'path',
          s2({ d: `M60 ${yb}C60 ${yb - 62} 240 ${yb - 62} 240 ${yb}Z`, fill: BUNFARVE[s.bolle] }),
        ),
        sv('path', { d: `M92 ${yb - 26}Q110 ${yb - 40} 136 ${yb - 43}`, class: 'q-glans' }),
      );
    if (s.bolle !== 'ligeglad') {
      for (let k = 0; k < 13; k++) {
        const x = 84 + k * 11 + (k % 2) * 3,
          y = yb - 46 * (1 - ((x - 150) / 90) ** 2) + 7 + (k % 3) * 4;
        bolle.append(
          s.bolle === 'perfekt'
            ? sv('circle', { cx: x, cy: y, r: 1.5, class: 'q-birkes' })
            : sv('ellipse', {
                cx: x,
                cy: y,
                rx: 2.8,
                ry: 1.4,
                transform: `rotate(${((k * 37) % 70) - 35} ${x} ${y})`,
                class: 'q-sesam',
              }),
        );
      }
    }
    if (s.kit !== 'nej')
      g(
        'kop',
        sv('path', s2({ d: 'M8 150h32v24a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z', fill: 'var(--paper)' })),
        sv('path', s2({ d: 'M40 156a8 8 0 0 1 0 16', fill: 'none' })),
        sv('path', { d: 'M18 142q-4-5 0-10t0-10M30 142q-4-5 0-10t0-10', class: 'q-damp' }),
      );
    if (s.kit === 'kit')
      g(
        'sodt',
        sv('circle', s2({ cx: 276, cy: 166, r: 17, fill: '#C98A4B' })),
        sv('path', {
          d: 'M276 166m-3 0a3 3 0 1 1 6 0a6 6 0 1 1-12 0a9 9 0 1 1 18 0a12 12 0 1 1-24 0',
          class: 'q-spiral',
        }),
      );
    if (s.pris) {
      const t = sv('text', { x: 271, y: 52, class: 'q-skrift', 'text-anchor': 'middle' });
      t.textContent = { 30: '< 30 kr.', 40: '< 40 kr.', alt: '∞ kr.' }[s.pris];
      g(
        'pris',
        sv('path', { d: `M247 47Q232 ${yb - 40} 214 ${yb - 24}`, class: 'q-snor' }),
        sv(
          'path',
          s2({ d: 'M250 34h40a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4h-40l-10-13z', fill: 'var(--paper)' }),
        ),
        sv('circle', { cx: 248, cy: 47, r: 2.4, class: 'q-oje' }),
        t,
      );
    }
    if (s.hvor) {
      const t = sv('text', { x: 172, y: 25, class: 'q-skrift lys', 'text-anchor': 'middle' });
      t.textContent = { her: 'Her!', kbh: 'KBH', aarhus: 'Aarhus', dk: 'DK' }[s.hvor];
      g(
        'hvor',
        sv('path', { d: `M150 ${yb - 40}V8`, class: 'q-pind' }),
        sv('path', s2({ d: 'M150 9h48l-8 10 8 10h-48z', fill: '#FF632C' })),
        t,
      );
    }
  }
  qScene.replaceChildren(...lag);
  if (!ny || ro.matches) return;
  const fald = [
    { transform: 'translateY(-110px)', opacity: 0 },
    { transform: 'translateY(5px) scaleY(.9)', opacity: 1, offset: 0.72 },
    { transform: 'none', opacity: 1 },
  ];
  const ind = { ost: 'top', kit: 'top', pris: 'pris', hvor: 'hvor', bolle: 'bolle', smor: 'smor' }[
    ny
  ];
  qScene
    .querySelector(`[data-k="${ind}"]`)
    ?.animate(fald, { duration: 560, easing: 'cubic-bezier(.3,.8,.4,1)' });
  if (ny === 'ost')
    qScene
      .querySelector('[data-k="ost"]')
      ?.animate(fald, { duration: 560, easing: 'cubic-bezier(.3,.8,.4,1)' });
  if (ny === 'kit') {
    qScene.querySelector('[data-k="kop"]')?.animate(
      [
        { transform: 'translateX(-70px)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 520, delay: 220, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' },
    );
    qScene.querySelector('[data-k="sodt"]')?.animate(
      [
        { transform: 'translateX(70px) rotate(90deg)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 560, delay: 340, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' },
    );
  }
};
const quizVisning = () => {
  if (visning === 'liste') listeTop = indhold.scrollTop;
  if (aktiv >= 0) {
    aktiv = -1;
    velg(-1);
  }
  visning = 'quiz';
  fraListe = false;
  ryddStem();
  ark.classList.remove('kort-ind', 'som-liste');
  markKnap();
  ark.setAttribute('aria-label', 'Find din bolle');
  if (!inde) history.replaceState(history.state, '', '#find-din-bolle');
};
const qHoved = trin => {
  const top = el('div', 'q-top');
  top.append(el('h2', null, 'Find din bolle'), el('p', 'q-trin', trin));
  return top;
};
const qVis = (ny, tast) => {
  const sp = SPM[qTrin],
    wrap = el('section', 'quiz');
  const bar = el('div', 'q-bar');
  for (let k = 0; k < SPM.length; k++)
    bar.append(el('i', k < qTrin ? 'ok' : k === qTrin ? 'nu' : null));
  const svar = el('div', 'q-svar');
  sp.svar.forEach(([v, tekst], k) => {
    if (v === 'her' && !navigator.geolocation) return;
    const b = el('button', 'q-knap', tekst);
    b.type = 'button';
    b.style.setProperty('--vip', `${[-0.8, 0.6, -0.4, 0.9][k]}deg`);
    b.addEventListener('click', () => qValg(sp.k, v, b));
    svar.append(b);
  });
  wrap.append(qHoved(`${qTrin + 1} af ${SPM.length}`), bar, qScene, el('h3', 'q-spm', sp.q), svar);
  if (qTrin) {
    const t = el('button', 'tilbage q-tilbage');
    t.type = 'button';
    t.append(ikon('M14.5 6 8.5 12l6 6'), 'Forrige');
    t.addEventListener('click', () => {
      qTrin--;
      delete qSvar[SPM[qTrin].k];
      tegnBolle();
      qVis();
    });
    wrap.append(t);
  }
  if (ark.hidden) indhold.replaceChildren(wrap);
  else glid(() => indhold.replaceChildren(wrap));
  tegnBolle(ny);
  if (tast) svar.querySelector('button')?.focus({ preventScroll: true });
};
const sted = () =>
  new Promise((ok, nej) =>
    navigator.geolocation.getCurrentPosition(
      p => ok({ lat: p.coords.latitude, lon: p.coords.longitude }),
      nej,
      { maximumAge: 300000, timeout: 12000 },
    ),
  );
const qValg = async (k, v, b) => {
  if (v === 'her' && !qMig) {
    b.classList.add('vent');
    try {
      qMig = mig || (await sted());
    } catch (e) {
      b.classList.remove('vent');
      b.textContent = 'Vi kunne ikke finde dig. Vælg et sted';
      b.disabled = true;
      return;
    }
  }
  if (v !== 'her' && k === 'hvor') qMig = null;
  qSvar[k] = v;
  qTrin++;
  if (qTrin < SPM.length) qVis(k, b.matches(':focus-visible'));
  else qFind();
};
const qPoint = p => {
  const v = p.besog[0],
    s = qSvar;
  if (v.bolle == null || v.ost == null || v.smor == null) return null;
  const w = { bolle: VAEGT.bolle[s.bolle], smor: VAEGT.smor[s.smor], ost: VAEGT.ost[s.ost] };
  let sum = w.bolle * v.bolle + w.smor * v.smor + w.ost * v.ost,
    n = w.bolle + w.smor + w.ost;
  if (s.kit !== 'nej') {
    sum += 1.2 * (v.kaffe ?? 3.5);
    n += 1.2;
  }
  if (s.kit === 'kit') {
    sum += 1.2 * (v.sodt ?? 3.5);
    n += 1.2;
  }
  let x = sum / n;
  const fam = ren(p.besog.map(b => b.ostetype || '').join(' '));
  if (OSTE[s.ost]) x += OSTE[s.ost].test(fam) ? 0.45 : fam.trim() ? -0.25 : 0;
  const max = { 30: 30, 40: 40 }[s.pris];
  if (max) x -= v.pris == null ? 0.15 : Math.max(0, v.pris - max) * 0.07;
  if (qMig) x -= Math.min(meter(qMig, p) / 1000, 12) * 0.1;
  return x;
};
const qFind = () => {
  const fra = {
    kbh: p => BYDELE.includes(p.by) || omraade(p) === 'Resten af KBH',
    aarhus: p => p.by === 'Aarhus',
    dk: p => omraade(p) !== 'Udlandet',
    her: p => meter(qMig, p) < 25000,
  }[qSvar.hvor];
  const aabne = steder
    .map((_, i) => i)
    .filter(i => !steder[i].lukket && omraade(steder[i]) !== 'Udlandet');
  let pulje = aabne.filter(i => fra(steder[i]));
  if (pulje.length < 3) pulje = aabne;
  qTop = pulje
    .map(i => ({ i, x: qPoint(steder[i]) }))
    .filter(r => r.x != null)
    .sort((a, b) => b.x - a.x)
    .slice(0, 3);
  const wrap = el('section', 'quiz q-leder');
  wrap.append(
    qHoved('Et øjeblik'),
    qScene,
    el('h3', 'q-spm', `Vi smager os igennem ${pulje.length} boller`),
  );
  glid(() => indhold.replaceChildren(wrap));
  tegnBolle('hvor');
  if (ro.matches) return qRes(0);
  qScene
    .animate(
      {
        transform: [
          'rotate(0)',
          'rotate(-5deg) scale(1.04)',
          'rotate(5deg) scale(1.06)',
          'rotate(-4deg) scale(1.04)',
          'rotate(3deg)',
          'rotate(0)',
        ],
      },
      { duration: 1300, delay: 450, easing: 'ease-in-out' },
    )
    .finished.then(() => qRes(0));
};
const qGrunde = p => {
  const v = p.besog[0],
    s = qSvar,
    g = [`BMO-score ${tal(v.bmo)}`];
  if (s.bolle === 'perfekt') g.push(`Bollen fik ${tal(v.bolle)} af 6`);
  if (s.smor === 'tyk') g.push(`Smørret fik ${tal(v.smor)} af 6`);
  const ost = p.besog.find(b => b.ostetype)?.ostetype;
  g.push(ost && s.ost !== 'meget' ? `Med ${ost}` : `Osten fik ${tal(v.ost)} af 6`);
  if (s.kit === 'kit' && v.kit != null) g.push(`Hele kittet fik ${tal(v.kit)}`);
  if (v.pris != null && s.pris !== 'alt') g.push(`Koster ${kr(v.pris)}`);
  if (qMig) g.push(`${langt(meter(qMig, p))} fra dig`);
  return g.slice(0, 4);
};
const konfetti = fra => {
  if (ro.matches) return;
  const r = fra.getBoundingClientRect(),
    box = el('div', 'konfetti');
  document.body.append(box);
  const farver = ['#FFB43F', '#FF632C', '#FFE7A0', '#F7C548', '#2B1D14', '#D9944F'];
  for (let n = 0; n < 48; n++) {
    const d = el('i', n % 3 ? null : 'tri');
    d.style.background = farver[n % farver.length];
    d.style.left = `${r.left + r.width / 2}px`;
    d.style.top = `${r.top + r.height / 2}px`;
    box.append(d);
    const a = Math.random() * Math.PI * 2,
      v = 110 + Math.random() * 230;
    d.animate(
      [
        { transform: 'translate(0,0) rotate(0)', opacity: 1 },
        {
          transform: `translate(${Math.cos(a) * v}px,${Math.sin(a) * v - 90}px) rotate(${Math.random() * 540}deg)`,
          opacity: 1,
          offset: 0.5,
        },
        {
          transform: `translate(${Math.cos(a) * v * 1.25}px,${Math.sin(a) * v + 280}px) rotate(${Math.random() * 900}deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 1500 + Math.random() * 700,
        easing: 'cubic-bezier(.2,.7,.4,1)',
        fill: 'forwards',
      },
    );
  }
  setTimeout(() => box.remove(), 2400);
};
const qRes = (k, tast) => {
  quizVisning();
  qVist = k;
  const r = qTop[k];
  if (!r) return quiz();
  const p = steder[r.i],
    pct = Math.max(41, Math.min(99, Math.round(36 + r.x * 11))),
    T = BOLLETYPER[bolletype(qSvar)];
  const wrap = el('section', 'quiz q-res');
  const scene = el('div', 'q-res-scene');
  const maerke = el('b', 'q-maerke');
  maerke.append(el('span', null, `${pct} %`), el('small', null, 'match'));
  scene.append(qScene, maerke);
  const navn = el('h2', 'q-navn', p.navn);
  const hvorfor = el('ul', 'fakta');
  for (const t of qGrunde(p)) hvorfor.append(el('li', null, t));
  const type = el('div', 'q-type');
  type.append(el('small', null, 'Din bolletype'), el('b', null, T[0]), el('p', null, T[1]));
  const knapper = el('div', 'tak-knapper');
  const vis = el('button', 'ig', 'Vis på kortet');
  vis.type = 'button';
  vis.addEventListener('click', e => aabnSted(r.i, 'fly', e.detail === 0));
  knapper.append(vis);
  if (qTop.length > 1) {
    const naeste = el('button', 'ig alt', k < qTop.length - 1 ? 'Næste bud' : 'Første bud');
    naeste.type = 'button';
    naeste.addEventListener('click', e => qRes((k + 1) % qTop.length, e.detail === 0));
    knapper.append(naeste);
  }
  const del = el('button', 'ig alt', 'Del');
  del.type = 'button';
  del.addEventListener('click', async () => {
    const tekst = `Jeg er ${T[0].toLocaleLowerCase('da')}, og min bolle med ost er ${p.navn}. Find din:`,
      url = `${location.origin}/kort/#find-din-bolle`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Find din bolle', text: tekst, url });
        return;
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(`${tekst} ${url}`);
      del.textContent = 'Kopieret';
      setTimeout(() => {
        del.textContent = 'Del';
      }, 1800);
    } catch (e) {}
  });
  const igen = el('button', 'tilbage q-igen');
  igen.type = 'button';
  igen.append(ikon('M4 12a8 8 0 1 0 2.4-5.7', 'M4 4v4.5h4.5'), 'Tag quizzen igen');
  igen.addEventListener('click', () => quiz(true));
  knapper.append(del);
  wrap.append(
    qHoved(k ? `Bud ${k + 1} af ${qTop.length}` : 'Resultat'),
    scene,
    el('p', 'q-kicker', k ? 'Et andet godt bud' : 'Din bolle er'),
    navn,
    el('p', 'sub', [p.by, qMig ? `${langt(meter(qMig, p))} væk` : ''].filter(Boolean).join(', ')),
    hvorfor,
    type,
    knapper,
    igen,
  );
  glid(() => indhold.replaceChildren(wrap));
  aabnArk();
  if (!ro.matches)
    maerke.animate(
      [
        { transform: 'scale(0) rotate(-40deg)' },
        { transform: 'scale(1.15) rotate(10deg)', offset: 0.7 },
        { transform: 'rotate(8deg)' },
      ],
      { duration: 650, delay: 150, easing: 'cubic-bezier(.3,1.2,.5,1)', fill: 'backwards' },
    );
  if (!k) {
    lager('bmo-bolletype', {
      type: bolletype(qSvar),
      typeNavn: T[0],
      typeTekst: T[1],
      navn: p.navn,
      slug: p.slug,
      pct,
      dato: new Date().toISOString().slice(0, 10),
    });
    requestAnimationFrame(() => konfetti(navn));
  }
  if (tast) vis.focus({ preventScroll: true });
};
const quiz = tast => {
  qSvar = {};
  qTrin = 0;
  qMig = null;
  if (!qScene)
    qScene = sv('svg', { viewBox: '0 0 300 196', class: 'q-scene', 'aria-hidden': 'true' });
  quizVisning();
  qVis(null, tast);
  aabnArk();
};

const STEM = '/api/stem.php';
const MDR = [
  'januar',
  'februar',
  'marts',
  'april',
  'maj',
  'juni',
  'juli',
  'august',
  'september',
  'oktober',
  'november',
  'december',
];
const SLAGS = { c: 'Café', b: 'Bageri', k: 'Konditori', r: 'Kaffebar' };
const STEMBESKED = {
  rate: 'Du har stemt mange gange på kort tid. Prøv igen senere.',
  igen: 'Der er allerede stemt mange gange på stedet fra dit netværk denne måned.',
  travlt: 'Der er kommet usædvanligt mange stemmer i dag. Prøv igen i morgen.',
  lukket: 'Afstemningen er slut. En ny starter den 1.',
};
const SLUTDAG = new Intl.DateTimeFormat('da-DK', {
  timeZone: 'Europe/Copenhagen',
  day: 'numeric',
  month: 'long',
});
const SOEG_IKON = ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', 'M15.5 15.5 20 20'];
let K = null,
  KI = null,
  stemData = null,
  stemMap = new Map(),
  stemT = 0,
  skaev = 0,
  stemTimer = 0,
  kAktiv = null,
  stemFraListe = false,
  stemAaben = null;
let loebEl = null,
  tomEl = null,
  urEl = null,
  talEl = null,
  stemInput = null;
const mdr = (r, stort) => {
  const n = MDR[+r.slice(5) - 1];
  return stort ? n[0].toUpperCase() + n.slice(1) : n;
};
const bolleNr = s => {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (h % 6) + 1;
};
const stemmer = n => `${n} ${n === 1 ? 'stemme' : 'stemmer'}`;
const hentK = async () => {
  if (!K) {
    const { kandidater } = await import('./kandidater.js?v=1');
    K = kandidater.map(([slug, navn, by, slags, lat, lon, antal]) => ({
      slug,
      navn,
      by,
      slags,
      lat,
      lon,
      antal: antal || 1,
      tekst: ren(`${navn} ${by}`),
    }));
    KI = new Map(K.map(k => [k.slug, k]));
  }
  return K;
};
const saetStem = j => {
  stemData = j;
  stemMap = new Map(j.stemmer);
  stemT = Date.now();
  skaev = j.nu * 1000 - Date.now();
};
const hentStem = async frisk => {
  if (!frisk && stemData && Date.now() - stemT < 10000) return stemData;
  try {
    const r = await fetch(STEM, { cache: 'no-store' });
    if (r.ok) saetStem(await r.json());
  } catch (e) {}
  return stemData;
};
const minStemme = () => {
  const m = lager('bmo-stem');
  return m && stemData && m.runde === stemData.runde ? m.sted : null;
};
const tilbage = () => {
  const m = Math.ceil((stemData.slut * 1000 - Date.now() - skaev) / 60000);
  if (m <= 0) return 'Afstemningen er slut';
  const t = Math.floor(m / 60),
    d = Math.floor(t / 24);
  return d >= 2
    ? `${d} dage tilbage`
    : t >= 1
      ? `${t} t og ${m % 60} min tilbage`
      : `${m} min tilbage`;
};
const resultat = () => {
  const f = stemData?.forrige;
  if (!f) return null;
  const v = f.top[0];
  return {
    nu: f.runde === stemData.runde,
    runde: f.runde,
    vinder: v && v[1] >= stemData.min ? v : null,
    top: f.top,
  };
};
const aktuelle = () =>
  !stemData ? [] : stemData.aaben ? stemData.stemmer : resultat()?.nu ? resultat().top : [];
const spoeg = () => {
  const src = map.getSource('kandidater');
  if (!src) return;
  if (!KI || (visning !== 'stem' && visning !== 'kandidat')) return void src.setData(TOM);
  const liste = aktuelle(),
    tal = new Map(liste),
    vis = new Set(liste.slice(0, 5).map(x => x[0]));
  if (kAktiv) vis.add(kAktiv);
  src.setData({
    type: 'FeatureCollection',
    features: [...vis]
      .filter(s => KI.has(s))
      .map(s => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [KI.get(s).lon, KI.get(s).lat] },
        properties: { s, b: bolleNr(s), n: String(tal.get(s) || 0), v: s === kAktiv ? 1 : 0 },
      })),
  });
};
const ryddStem = () => {
  clearTimeout(stemTimer);
  kAktiv = null;
  loebEl = tomEl = urEl = talEl = stemInput = null;
  spoeg();
};
const stemVisning = (navn, hash) => {
  if (aktiv >= 0) {
    aktiv = -1;
    velg(-1);
  }
  fraListe = false;
  ark.classList.remove('kort-ind', 'som-liste');
  markKnap();
  ark.setAttribute('aria-label', navn);
  if (!inde) history.replaceState(history.state, '', hash);
};
const tilbageKnap = (tekst, fn) => {
  const b = el('button', 'tilbage');
  b.type = 'button';
  b.append(ikon('M14.5 6 8.5 12l6 6'), tekst);
  b.addEventListener('click', fn);
  return b;
};
const navnKnap = (slug, tekst) => {
  const b = el('button', 'navn-knap', tekst);
  b.type = 'button';
  b.addEventListener('click', e => aabnKandidat(slug, 'fly', e.detail === 0));
  return b;
};
const loebRad = (slug, n, i, maks) => {
  const k = KI.get(slug),
    li = el('li'),
    b = el('button', 'rad');
  li.dataset.s = slug;
  b.type = 'button';
  const nv = el('span', 'nv'),
    bar = el('i', 'bar'),
    fyld = el('i');
  fyld.style.width = `${Math.round((n / maks) * 100)}%`;
  bar.append(fyld);
  nv.append(
    el('b', null, k ? k.navn : slug),
    el('small', null, k ? (k.antal > 1 ? `${k.antal} steder` : k.by) : ''),
    bar,
  );
  b.append(
    el('span', i ? 'plads' : 'plads forst', String(i + 1)),
    nv,
    el('span', 'tal-stem', String(n)),
  );
  b.setAttribute('aria-label', `Nr. ${i + 1}: ${k ? k.navn : slug}, ${stemmer(n)}`);
  b.addEventListener('click', e => aabnKandidat(slug, 'fly', e.detail === 0));
  li.append(b);
  return li;
};
const tegnLoeb = (ol, liste) => {
  const foer = new Map(
    [...ol.children].map(li => [
      li.dataset.s,
      [li.getBoundingClientRect().top, li.querySelector('.bar i').style.width],
    ]),
  );
  const maks = Math.max(1, ...liste.map(x => x[1]));
  ol.replaceChildren(...liste.map(([s, n], i) => loebRad(s, n, i, maks)));
  if (ro.matches) return;
  [...ol.children].forEach((li, i) => {
    const f = foer.get(li.dataset.s),
      fyld = li.querySelector('.bar i');
    if (!foer.size)
      return void fyld.animate(
        { width: ['0%', fyld.style.width] },
        {
          duration: 900,
          delay: 120 + i * 90,
          easing: 'cubic-bezier(.2,.9,.3,1)',
          fill: 'backwards',
        },
      );
    if (!f)
      return void li.animate(
        { opacity: [0, 1], transform: ['translateX(-10px)', 'none'] },
        { duration: 450, easing: 'ease-out' },
      );
    const dy = f[0] - li.getBoundingClientRect().top;
    if (Math.abs(dy) > 1)
      li.animate(
        { transform: [`translateY(${dy}px)`, 'none'] },
        { duration: 650, easing: 'cubic-bezier(.3,1.3,.5,1)' },
      );
    if (f[1] !== fyld.style.width)
      fyld.animate(
        { width: [f[1], fyld.style.width] },
        { duration: 700, easing: 'cubic-bezier(.2,.9,.3,1)' },
      );
  });
};
const vinderBlok = r => {
  const box = el('div', r.nu ? 'vinder nu' : 'vinder');
  if (!r.vinder) {
    box.append(
      el('small', null, r.nu ? 'Månedens vinder' : `Vinderen i ${mdr(r.runde)}`),
      el('p', null, `Ingen vinder i ${mdr(r.runde)}. Intet sted nåede ${stemData.min} stemmer.`),
    );
    return box;
  }
  const [slug, n] = r.vinder,
    k = KI.get(slug),
    i = steder.findIndex(p => p.folket?.[0] === r.runde);
  box.append(el('small', null, r.nu ? 'Månedens vinder' : `Vinderen i ${mdr(r.runde)}`));
  if (i >= 0) {
    const b = el('button', 'navn-knap', steder[i].navn);
    b.type = 'button';
    b.addEventListener('click', e => aabnSted(i, 'fly', e.detail === 0));
    box.append(b, el('p', null, `${stemmer(n)}. BMO har anmeldt den.`));
  } else
    box.append(
      k ? navnKnap(slug, k.navn) : el('b', null, slug),
      el('p', null, `${stemmer(n)}. Venter på BMO's besøg.`),
    );
  return box;
};
const oplys = () => {
  const p = el(
    'p',
    'fint',
    'Anonymt: intet navn, intet login og ingen cookies. Hver browser har én stemme om måneden, som kan flyttes eller trækkes tilbage, indtil afstemningen slutter. Der kan kun komme få stemmer på samme sted fra samme netværk, og en lille regneopgave i din browser holder robotter ude. Steder fra OpenStreetMap. ',
  );
  const a = el('a', null, 'Læs mere');
  a.href = '/#privatliv';
  a.target = '_top';
  p.append(a);
  return p;
};
const kRad = k => {
  const li = el('li'),
    b = el('button', 'rad');
  b.type = 'button';
  const img = el('img');
  img.src = `../assets/bun-${bolleNr(k.slug)}.svg`;
  img.alt = '';
  img.width = 44;
  img.height = 31;
  const nv = el('span', 'nv');
  nv.append(
    el('b', null, k.navn),
    el('small', null, k.antal > 1 ? `${k.antal} steder` : `${SLAGS[k.slags]}, ${k.by}`),
  );
  b.append(img, nv);
  const n = stemMap.get(k.slug) || 0;
  if (n) {
    const t = el('span', 'tal-stem', String(n));
    t.setAttribute('aria-label', stemmer(n));
    b.append(t);
  }
  b.addEventListener('click', e => aabnKandidat(k.slug, 'fly', e.detail === 0));
  li.append(b);
  return li;
};
const soegBlok = () => {
  const box = el('div', 'stem-soeg'),
    felt = el('label', 'felt'),
    inp = el('input');
  Object.assign(inp, {
    type: 'search',
    placeholder: 'Søg café eller bageri',
    autocomplete: 'off',
    spellcheck: false,
    enterKeyHint: 'search',
  });
  inp.setAttribute('aria-label', 'Søg blandt caféer og bagerier, BMO ikke har anmeldt');
  felt.append(ikon(...SOEG_IKON), inp);
  const antal = el('p', 'antal'),
    ul = el('ul', 'alle');
  antal.setAttribute('aria-live', 'polite');
  const vis = () => {
    const ord = ren(inp.value.trim()).split(/\s+/).filter(Boolean);
    const hits = ord.length
      ? K.filter(k => ord.every(w => k.tekst.includes(w))).sort(
          (a, b) =>
            (stemMap.get(b.slug) || 0) - (stemMap.get(a.slug) || 0) ||
            a.navn.localeCompare(b.navn, 'da'),
        )
      : [];
    antal.textContent = !ord.length
      ? `${K.length} caféer og bagerier i København og på Frederiksberg`
      : hits.length
        ? `${hits.length} ${hits.length === 1 ? 'sted' : 'steder'}`
        : 'Ingen steder passer';
    ul.replaceChildren(...hits.slice(0, 40).map(kRad));
  };
  inp.addEventListener('input', vis);
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') ul.querySelector('button')?.click();
  });
  vis();
  box.append(felt, antal, ul);
  stemInput = inp;
  return box;
};
const opdaterUr = () => {
  if (urEl && stemData)
    urEl.textContent = `Slutter ${SLUTDAG.format(new Date(stemData.slut * 1000))} kl. 20. ${tilbage()}.`;
};
const fest = fra => {
  if (lager('bmo-stem-fest') === stemData.runde) return;
  lager('bmo-stem-fest', stemData.runde);
  requestAnimationFrame(() => konfetti(fra));
};
const fortryd = async (knap, status) => {
  if (!knap.dataset.sikker) {
    knap.dataset.sikker = '1';
    knap.textContent = 'Tryk igen for at fortryde';
    return;
  }
  knap.disabled = true;
  try {
    saetStem(await post({ action: 'fortryd', enhed: enhed() }, STEM));
    lager('bmo-stem', null);
    if (visning === 'kandidat' && KI.get(kAktiv))
      tegnKandidat(KI.get(kAktiv), false, 'Din stemme er trukket tilbage.');
    else if (visning === 'stem') tegnStem();
    spoeg();
  } catch (err) {
    status.textContent = STEMBESKED[err.kode] || 'Det gik ikke. Prøv igen om lidt.';
    knap.disabled = false;
  }
};
const dinBlok = () => {
  const m = minStemme(),
    k = m && KI.get(m),
    box = el('div', 'din-stemme');
  if (!k) {
    box.hidden = true;
    return box;
  }
  const status = el('p', 'status');
  status.setAttribute('aria-live', 'polite');
  const kn = el('div', 'tak-knapper');
  const skift = el('button', 'ig alt', 'Skift stemme');
  skift.type = 'button';
  skift.addEventListener('click', () => {
    stemInput?.focus();
    stemInput?.scrollIntoView({ block: 'center', behavior: ro.matches ? 'auto' : 'smooth' });
  });
  const fr = el('button', 'ryd', 'Fortryd min stemme');
  fr.type = 'button';
  fr.addEventListener('click', () => fortryd(fr, status));
  kn.append(skift, fr);
  box.append(el('small', null, 'Din stemme'), navnKnap(k.slug, k.navn), kn, status);
  return box;
};
const tegnStem = (tast, henter) => {
  const d = stemData,
    wrap = el('section', 'stem');
  if (stemFraListe) wrap.append(tilbageKnap('Liste', () => visListe()));
  const h = el('h2', null, 'Folkets næste bolle');
  h.tabIndex = -1;
  const top = el('div', 'q-top');
  top.append(h, el('p', 'q-trin', d ? mdr(d.runde, true) : ''));
  wrap.append(top);
  loebEl = tomEl = urEl = stemInput = null;
  if (!d || !K) {
    wrap.append(
      el(
        'p',
        'sub',
        henter ? 'Henter stemmerne…' : 'Afstemningen kan ikke hentes lige nu. Prøv igen om lidt.',
      ),
    );
    glid(() => indhold.replaceChildren(wrap));
    return;
  }
  const r = resultat(),
    liste = aktuelle().slice(0, 5);
  stemAaben = d.aaben;
  wrap.append(
    el(
      'p',
      'sub',
      d.aaben
        ? 'Hvor skal BMO hen næste gang? Stem på en café eller et bageri, som BMO ikke har anmeldt endnu.'
        : `Afstemningen for ${mdr(d.runde)} er slut.`,
    ),
  );
  if (d.aaben) {
    urEl = el('p', 'stem-ur');
    wrap.append(urEl);
  }
  let vb = null;
  if (r?.nu) {
    vb = vinderBlok(r);
    wrap.append(vb);
  }
  loebEl = el('ol', 'loeb');
  loebEl.hidden = !liste.length;
  wrap.append(loebEl);
  if (d.aaben) {
    tomEl = el('p', 'stem-tom', 'Ingen har stemt endnu. Bliv den første.');
    tomEl.hidden = Boolean(liste.length);
    wrap.append(tomEl, dinBlok(), soegBlok());
  } else wrap.append(el('p', 'sub', `Næste afstemning starter 1. ${MDR[+d.runde.slice(5) % 12]}.`));
  if (r && !r.nu) wrap.append(vinderBlok(r));
  wrap.append(oplys());
  glid(() => indhold.replaceChildren(wrap));
  tegnLoeb(loebEl, liste);
  opdaterUr();
  if (tast) h.focus({ preventScroll: true });
  if (vb && r.vinder) fest(vb);
};
const opdaterTal = () => {
  if (!talEl || !kAktiv) return;
  const liste = aktuelle(),
    n = new Map(liste).get(kAktiv) || 0,
    i = liste.findIndex(x => x[0] === kAktiv);
  talEl.textContent = !n
    ? 'Ingen stemmer endnu'
    : `${stemmer(n)}${i >= 0 && i < 5 ? `, nr. ${i + 1}${stemData.aaben ? ' lige nu' : ''}` : ''}`;
};
const opdaterStem = () => {
  if (!stemData) return;
  if (visning === 'stem') {
    if (stemData.aaben !== stemAaben || !loebEl) return tegnStem();
    const liste = aktuelle().slice(0, 5);
    loebEl.hidden = !liste.length;
    if (tomEl) tomEl.hidden = Boolean(liste.length);
    tegnLoeb(loebEl, liste);
    opdaterUr();
  } else if (visning === 'kandidat') {
    if (stemData.aaben !== stemAaben && KI.get(kAktiv)) return tegnKandidat(KI.get(kAktiv));
    opdaterTal();
  }
  spoeg();
};
const puls = () => {
  clearTimeout(stemTimer);
  stemTimer = setTimeout(async () => {
    if (visning !== 'stem' && visning !== 'kandidat') return;
    if (document.visibilityState === 'visible') {
      await hentStem(true);
      opdaterStem();
    }
    puls();
  }, 15000);
};
const stemPaa = async (k, knap, status) => {
  const tekst = knap.textContent,
    fokus = document.activeElement === knap;
  knap.disabled = true;
  knap.textContent = 'Sender…';
  status.textContent = '';
  try {
    const svar = await indsend({ action: 'stem', enhed: enhed(), sted: k.slug }, STEM);
    saetStem(svar);
    lager('bmo-stem', { runde: svar.runde, sted: svar.din });
    if (visning === 'kandidat' && kAktiv === k.slug) {
      tegnKandidat(k, false, `Tak! Din stemme på ${k.navn} er talt med.`);
      if (talEl) konfetti(talEl);
      if (fokus) indhold.querySelector('h2')?.focus({ preventScroll: true });
    }
    spoeg();
  } catch (err) {
    status.textContent = STEMBESKED[err.kode] || 'Det gik ikke. Prøv igen om lidt.';
    knap.textContent = tekst;
    knap.disabled = false;
  }
};
const delStem = k => {
  const b = el('button', 'ig alt del');
  b.type = 'button';
  b.append(ikon(...DEL), 'Del');
  b.addEventListener('click', async () => {
    const url = `${location.origin}/kort/#stem/${k.slug}`,
      tekst = `Stem på ${k.navn} som BMO's næste bolle`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Folkets næste bolle', text: tekst, url });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${tekst}: ${url}`);
    } catch (e) {
      return;
    }
    b.classList.add('ok');
    setTimeout(() => b.classList.remove('ok'), 1800);
  });
  return b;
};
const tegnKandidat = (k, tast, besked) => {
  const d = stemData,
    m = minStemme();
  stemAaben = d?.aaben ?? null;
  const wrap = el('section', 'stem kandidat');
  const hoved = el('header'),
    img = el('img'),
    t = el('div'),
    h = el('h2', null, k.navn);
  img.src = `../assets/bun-${bolleNr(k.slug)}.svg`;
  img.alt = '';
  img.width = 56;
  img.height = 56;
  h.tabIndex = -1;
  t.append(
    el('span', 'kandidat-skilt', 'Ikke anmeldt endnu'),
    h,
    el(
      'p',
      'sub',
      k.antal > 1 ? `Kæde med ${k.antal} steder i København` : `${SLAGS[k.slags]}, ${k.by}`,
    ),
  );
  hoved.append(img, t);
  talEl = el('p', 'stem-tal');
  const status = el('p', 'status', besked || '');
  status.setAttribute('aria-live', 'polite');
  const kn = el('div', 'tak-knapper');
  if (d?.aaben) {
    if (m === k.slug) {
      const fr = el('button', 'ryd', 'Fortryd min stemme');
      fr.type = 'button';
      fr.addEventListener('click', () => fortryd(fr, status));
      kn.append(el('span', 'din-maerke', 'Din stemme'), fr);
    } else {
      const s = el('button', 'ig stem-knap', m ? 'Flyt min stemme hertil' : `Stem på ${k.navn}`);
      s.type = 'button';
      s.addEventListener('click', () => stemPaa(k, s, status));
      kn.append(s);
    }
  }
  kn.append(delStem(k));
  if (k.antal === 1)
    kn.append(
      ud(
        'ig alt',
        'Vis rute',
        APPLE
          ? `https://maps.apple.com/?daddr=${k.lat},${k.lon}`
          : `https://www.google.com/maps/dir/?api=1&destination=${k.lat},${k.lon}`,
      ),
    );
  wrap.append(
    tilbageKnap('Folkets næste bolle', e => aabnStem(e.detail === 0)),
    hoved,
    talEl,
    kn,
    status,
  );
  if (d?.aaben)
    wrap.append(
      el(
        'p',
        'fint',
        m && m !== k.slug && KI.get(m)
          ? `Du har stemt på ${KI.get(m).navn}. Én stemme pr. browser om måneden, og du kan flytte den, indtil afstemningen slutter.`
          : 'Én stemme pr. browser om måneden, og du kan flytte den, indtil afstemningen slutter.',
      ),
    );
  else if (d)
    wrap.append(
      el(
        'p',
        'fint',
        `Afstemningen for ${mdr(d.runde)} er slut. Næste starter 1. ${MDR[+d.runde.slice(5) % 12]}.`,
      ),
    );
  glid(() => indhold.replaceChildren(wrap));
  opdaterTal();
  if (tast) h.focus({ preventScroll: true });
};
const aabnStem = async tast => {
  if (visning === 'liste') {
    listeTop = indhold.scrollTop;
    stemFraListe = true;
  } else if (visning !== 'kandidat' && visning !== 'stem') stemFraListe = false;
  visning = 'stem';
  kAktiv = null;
  stemVisning('Folkets næste bolle', '#stem');
  const klar = Boolean(stemData && K);
  tegnStem(tast && klar, !klar);
  aabnArk();
  spoeg();
  await Promise.all([hentK().catch(() => {}), hentStem(true)]);
  if (visning !== 'stem') return;
  if (klar) opdaterStem();
  else tegnStem(tast);
  if (stemData?.aaben && !opgaver[STEM]) nyOpgave(STEM);
  spoeg();
  puls();
};
const aabnKandidat = async (slug, flyt = false, tast = false) => {
  await hentK().catch(() => {});
  const k = KI?.get(slug);
  if (!k) return void aabnStem(tast);
  if (visning !== 'stem' && visning !== 'kandidat') stemFraListe = false;
  visning = 'kandidat';
  kAktiv = slug;
  stemVisning(k.navn, `#stem/${slug}`);
  if (!stemData) await hentStem();
  if (visning !== 'kandidat' || kAktiv !== slug) return;
  tegnKandidat(k, tast);
  aabnArk();
  spoeg();
  if (flyt) flyvTil(k, flyt);
  if (stemData?.aaben && !opgaver[STEM]) nyOpgave(STEM);
  puls();
};

map.on('click', 'boller', e => {
  const f = e.features[0];
  if (f) aabnSted(f.properties.i);
});
map.on('click', 'bunker', async e => {
  const f = e.features[0];
  const z = await map.getSource('steder').getClusterExpansionZoom(f.properties.cluster_id);
  map.easeTo({
    center: f.geometry.coordinates,
    zoom: Math.min(z + 0.3, 16),
    duration: ro.matches ? 0 : 600,
  });
});
map.on('click', 'spoeg', e => {
  const f = e.features[0];
  if (f) aabnKandidat(f.properties.s, 'ease');
});
map.on('click', e => {
  if (
    !map.queryRenderedFeatures(e.point, { layers: ['boller', 'bunker', 'valgt', 'spoeg'] }).length
  )
    luk();
});
for (const l of ['boller', 'bunker', 'spoeg']) {
  map.on('mouseenter', l, () => {
    map.getCanvas().style.cursor = 'pointer';
  });
  map.on('mouseleave', l, () => {
    map.getCanvas().style.cursor = '';
  });
}

$('#sted .x').addEventListener('click', luk);
addEventListener('keydown', e => {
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
  verden.setAttribute('aria-label', ude ? 'København' : 'Hele verden');
  luk();
  nulPad();
  map.fitBounds(ude ? ALT : KBH, { padding: pad(), duration: ro.matches ? 0 : 1600 });
};
verden.addEventListener('click', visAlt);

const tema = $('#tema');
const mal = nat => {
  const t = nat ? 'nat' : 'dag';
  for (const l of [...lag[t], ...stLag(t)]) {
    for (const [k, v] of Object.entries(l.paint || {})) map.setPaintProperty(l.id, k, v);
  }
};
const settTema = nat => {
  root.classList.toggle('dark', nat);
  tema.setAttribute('aria-pressed', String(nat));
  document.querySelector('meta[name="theme-color"]').content = nat ? '#141B2F' : '#F9F3E8';
  if (root.classList.contains('klar')) mal(nat);
  else map.once('load', () => mal(mork()));
};
tema.setAttribute('aria-pressed', String(mork()));
let snur = false;
const kryds = async nat => {
  if (!root.classList.contains('klar')) return settTema(nat);
  const cv = map.getCanvas(),
    foto = el('canvas', 'foto');
  await new Promise(ok => {
    const tag = () => {
      foto.width = cv.width;
      foto.height = cv.height;
      try {
        foto.getContext('2d').drawImage(cv, 0, 0);
      } catch (e) {}
      ok();
    };
    map.once('render', tag);
    map.triggerRepaint();
    setTimeout(() => {
      map.off('render', tag);
      ok();
    }, 400);
  });
  if (foto.width) $('#kort').append(foto);
  settTema(nat);
  await Promise.race([
    new Promise(ok => map.once('idle', ok)),
    new Promise(ok => setTimeout(ok, 700)),
  ]);
  await foto
    .animate({ opacity: [1, 0] }, { duration: 900, easing: 'ease-in-out', fill: 'forwards' })
    .finished.catch(() => {});
  foto.remove();
};
const vend = async nat => {
  snur = true;
  const hjem = $('.hjem'),
    sky = el('div', nat ? 'sky' : 'sky am'),
    glow = el('i', 'glow'),
    orb = $(nat ? '#maane' : '#sol').content.firstElementChild.cloneNode(true),
    t0 = performance.now();
  const til = ms => new Promise(ok => setTimeout(ok, ms - (performance.now() - t0)));
  const flip = async skift => {
    const half = hjem.animate(
      {
        transform: [
          'perspective(20rem) translateY(0) rotateY(0deg)',
          'perspective(20rem) translateY(-.5rem) rotateY(90deg)',
        ],
      },
      { duration: 420, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards', composite: 'add' },
    );
    await half.finished;
    skift();
    const back = hjem.animate(
      {
        transform: [
          'perspective(20rem) translateY(-.5rem) rotateY(-90deg)',
          'perspective(20rem) translateY(0) rotateY(0deg)',
        ],
      },
      { duration: 750, easing: 'cubic-bezier(.25,1.6,.45,1)', composite: 'add' },
    );
    half.cancel();
    await back.finished;
  };
  try {
    const W = innerWidth,
      H = innerHeight,
      r = hjem.getBoundingClientRect(),
      P = [r.left + r.width / 2, r.top + r.height / 2];
    const pre = new Image();
    pre.src = `../assets/bmo-logo${nat ? '-night.webp?v=2' : '.webp'}`;
    sky.setAttribute('aria-hidden', 'true');
    sky.style.setProperty('--o', `${Math.round(r.width * 4)}px`);
    glow.style.translate = `${P[0]}px ${P[1]}px`;
    sky.append(glow);
    document.body.append(sky);
    root.classList.add(nat ? 'dusk' : 'dawn');
    glow.animate(
      [
        { opacity: 0, scale: 0.3, rotate: '0deg' },
        { opacity: 1, scale: 1, offset: 0.35 },
        { opacity: 1, offset: 0.7 },
        { opacity: 0, scale: 1.15, rotate: '50deg' },
      ],
      { delay: 350, duration: 2700, easing: 'ease-in-out' },
    );
    if (nat) {
      const stjerner = Array.from(
        { length: Math.round(Math.min(Math.max((W * H) / 50000, 10), 26)) },
        () => [Math.random() * W, Math.random() * H],
      );
      stjerner
        .sort((a, b) => Math.hypot(a[0] - P[0], a[1] - P[1]) - Math.hypot(b[0] - P[0], b[1] - P[1]))
        .forEach(([x, y], i) => {
          const s = el('i', 'star');
          s.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
          s.style.setProperty('--z', `${Math.round(6 + Math.random() * 12)}px`);
          s.style.animationDelay = `-${(Math.random() * 1.2).toFixed(2)}s`;
          sky.append(s);
          s.animate(
            [
              { scale: 0, rotate: '-90deg' },
              { scale: 1.35, rotate: '0deg', offset: 0.4 },
              { scale: 1, rotate: '0deg' },
            ],
            {
              delay: 900 + (i / stjerner.length) * 1100 + Math.random() * 150,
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
    await flip(() => hjem.prepend(orb));
    await til(1600);
    const skift = kryds(nat);
    await til(2600);
    await Promise.race([pre.decode().catch(() => {}), new Promise(ok => setTimeout(ok, 250))]);
    await flip(() => orb.remove());
    await skift;
  } catch (e) {
    if (mork() !== nat) settTema(nat);
  } finally {
    $('#kort .foto')?.remove();
    sky.remove();
    orb.remove();
    root.classList.remove('dusk', 'dawn');
    snur = false;
  }
};
tema.addEventListener('click', () => {
  if (snur)
    return void tema.animate(
      { rotate: ['0deg', '-16deg', '13deg', '-8deg', '0deg'] },
      { duration: 420, easing: 'ease-out' },
    );
  const nat = !mork();
  try {
    localStorage.setItem('bmo-mode', nat ? 'dark' : 'light');
  } catch (e) {}
  if (ro.matches) settTema(nat);
  else vend(nat);
});
const synk = () => {
  let nat = false;
  try {
    nat = localStorage.getItem('bmo-mode') === 'dark';
  } catch (e) {}
  if (nat !== mork()) settTema(nat);
};
addEventListener('storage', e => {
  if (e.key === 'bmo-mode') synk();
});
addEventListener('pageshow', e => {
  if (e.persisted) synk();
});

$('.tal').textContent =
  `${steder.length} steder, ${steder.reduce((n, p) => n + p.besog.length, 0)} anmeldelser`;
const kredit = $('.kredit');
const info = $('.kredit .info');
const fold = aaben => {
  kredit.classList.toggle('lukket', !aaben);
  info.setAttribute('aria-expanded', String(aaben));
};
info.addEventListener('click', () => fold(kredit.classList.contains('lukket')));
const inde = window.parent !== window;
const tidKredit = () => {
  const t = setTimeout(() => fold(false), 5000);
  map.once('movestart', () => {
    clearTimeout(t);
    fold(false);
  });
};
const fraHash = () => SLUG.indexOf(decodeURIComponent(location.hash.slice(1)).toLowerCase());
const stemHash = () => {
  const m = /^#stem(?:\/([^/]+))?$/.exec(location.hash);
  if (!m) return false;
  if (m[1]) aabnKandidat(decodeURIComponent(m[1]).toLowerCase(), 'fly');
  else if (visning !== 'stem') aabnStem();
  return true;
};
addEventListener('hashchange', () => {
  if (location.hash === '#find-din-bolle') {
    if (visning !== 'quiz') quiz();
    return;
  }
  if (stemHash()) return;
  const i = fraHash();
  if (i >= 0) aabnSted(i, 'fly');
});
map.once('load', () => {
  root.classList.add('klar');
  const h = inde ? -1 : fraHash();
  if (h >= 0) aabnSted(h, 'fly');
  else if (!inde && location.hash === '#find-din-bolle') quiz();
  else if (!inde) stemHash();
  if (inde) parent.postMessage('kort-klar', location.origin);
  else tidKredit();
});
let gem = null;
const dyk = v => {
  if (v === 'ned') {
    if (gem) map.easeTo({ ...gem, duration: 1900, easing: t => 1 - (1 - t) ** 3 });
    gem = null;
    return;
  }
  if (!gem) gem = { center: map.getCenter(), zoom: map.getZoom() };
  const op = { center: gem.center, zoom: Math.max(gem.zoom - 5.5, 1) };
  map.stop();
  if (v === 'hiv') map.easeTo({ ...op, duration: 1200, easing: t => t * t * t });
  else map.jumpTo(op);
};
if (inde) {
  $('.hjem').addEventListener('click', e => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    parent.postMessage(e.detail ? 'kort-hjem' : 'kort-hjem-tast', location.origin);
  });
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== parent) return;
    if (Array.isArray(e.data?.kant)) {
      ['--sat', '--sar', '--sab', '--sal'].forEach((k, i) =>
        root.style.setProperty(k, `${Math.max(0, +e.data.kant[i] || 0)}px`),
      );
      return;
    }
    if (e.data?.dyk) return void dyk(e.data.dyk);
    if (e.data?.vis === 'stem') return void aabnStem();
    if (e.data !== 'kort-vist') return;
    fold(true);
    tidKredit();
  });
} else {
  $('.hjem').addEventListener('click', e => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if ($('.portal')) return;
    try {
      sessionStorage.setItem('bmo-hjem', (e.detail ? 'm' : 'k') + Date.now());
    } catch (x) {}
    const url = e.currentTarget.href;
    if (ro.matches) {
      location.href = url;
      return;
    }
    const r = e.currentTarget.getBoundingClientRect(),
      x = Math.round(r.left + r.width / 2),
      y = Math.round(r.top + r.height / 2);
    const R = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 2;
    const d = el('div', 'portal');
    document.body.append(d);
    d.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${R}px at ${x}px ${y}px)`] },
      { duration: 480, easing: 'cubic-bezier(.25,0,.2,1)', fill: 'forwards' },
    ).finished.then(() => {
      location.href = url;
    });
  });
  addEventListener('pageshow', e => {
    if (e.persisted) $('.portal')?.remove();
  });
}
$('.top').addEventListener('click', e => {
  if (!e.target.closest('.hjem')) $('.hjem').dispatchEvent(new MouseEvent('click', e));
});
