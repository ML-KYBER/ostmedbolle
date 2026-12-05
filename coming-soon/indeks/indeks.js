import { steder } from '../kort/js/place-data.js';
import { pricedVisits } from './visits.js';
import { priser, hentet } from './data.js?v=2';
import { setupConsent } from '../assets/js/consent.js';

setupConsent({ page: 'indeks' });

document.documentElement.classList.add('js');
const besog = pricedVisits(steder);
const NS = 'http://www.w3.org/2000/svg';
const $ = id => document.getElementById(id);
const ro = matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
};
const sv = (tag, a = {}, txt) => {
  const e = document.createElementNS(NS, tag);
  for (const k in a) e.setAttribute(k, a[k]);
  if (txt != null) e.textContent = txt;
  return e;
};
const saet = (node, ...dele) =>
  node.replaceChildren(...dele.map(d => (Array.isArray(d) ? el(d[0], null, d[1]) : d)));
const krTal = v =>
  Number.isInteger(v)
    ? `${v}`
    : Number.isInteger(v * 2)
      ? v.toFixed(1).replace('.', ',')
      : `${Math.round(v)}`;
const kr = v => `${krTal(v)} kr.`;
const procent = v => `${Math.round(v)} %`;
const pm = v => {
  const r = Math.round(v);
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)} %`;
};
const steg = v =>
  v >= 0.5 ? `steg ${Math.round(v)} %` : v <= -0.5 ? `faldt ${Math.round(-v)} %` : 'stod stille';
const komma = (v, d = 1) => v.toFixed(d).replace('.', ',');
const dato = s =>
  new Date(`${s.length === 7 ? `${s}-15` : s}T12:00:00`).toLocaleDateString(
    'da-DK',
    s.length === 7
      ? { month: 'long', year: 'numeric' }
      : { day: 'numeric', month: 'long', year: 'numeric' },
  );
const og = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} og ${a.at(-1)}` : a[0]);
const sorteret = a => [...a].sort((x, y) => x - y);
const median = a => {
  const s = sorteret(a),
    n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};
const kvartil = (a, p) => {
  const s = sorteret(a),
    h = p * (s.length + 1),
    lo = Math.floor(h);
  if (lo < 1) return s[0];
  if (lo >= s.length) return s[s.length - 1];
  return s[lo - 1] + (h - lo) * (s[lo] - s[lo - 1]);
};

const alle = besog.map(b => b.pris);
const N = alle.length;
const typisk = median(alle);
const aarene = [...new Set(besog.map(b => b.dato.slice(0, 4)))].sort();
const perAar = aarene.map(aar => {
  const v = besog.filter(b => b.dato.startsWith(aar)),
    p = v.map(b => b.pris),
    k = v.map(b => b.prisKit).filter(x => x != null);
  return {
    aar,
    n: v.length,
    median: median(p),
    min: Math.min(...p),
    max: Math.max(...p),
    kit: k.length ? median(k) : null,
    nKit: k.length,
  };
});
const sikre = perAar.filter(a => a.n >= 10);
const A = sikre[0],
  B = sikre.at(-1);
const efter = perAar.filter(a => a.aar > B.aar);
const snit = (k, aar) => {
  const v = Object.entries(priser[k].data)
    .filter(([m]) => m.startsWith(aar))
    .map(([, x]) => x);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};
const aendring = k => (snit(k, B.aar) / snit(k, A.aar) - 1) * 100;
const bolleAendring = (B.median / A.median - 1) * 100;
const refFaktor = A.median / snit('alt', A.aar);
const sidsteMdr = Object.keys(priser.alt.data).sort().at(-1);

const tip = $('tip');
const visTip = (e, titel, ...linjer) => {
  saet(tip, ['b', titel], ...linjer.flatMap(l => [el('br'), document.createTextNode(l)]).slice(1));
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.left = `${Math.min(e.clientX + 14, innerWidth - r.width - 8)}px`;
  tip.style.top = `${e.clientY + 16 + r.height > innerHeight ? e.clientY - r.height - 12 : e.clientY + 16}px`;
};
const skjulTip = () => {
  tip.hidden = true;
};
addEventListener('scroll', skjulTip, { passive: true });
const hit = (g, cx, cy, b) => {
  const c = sv('circle', {
    cx,
    cy,
    r: 10,
    class: 'hit',
    tabindex: '0',
    role: 'img',
    'aria-label': `${b.navn}, ${b.by}, ${kr(b.pris)}`,
  });
  const vis = e =>
    visTip(
      e.clientX != null
        ? e
        : { clientX: c.getBoundingClientRect().right, clientY: c.getBoundingClientRect().top },
      b.navn,
      `${b.by}, ${dato(b.dato)}`,
      `${kr(b.pris)}${b.bmo != null ? `, BMO-score ${komma(b.bmo)}` : ''}`,
    );
  c.addEventListener('pointerenter', vis);
  c.addEventListener('pointermove', vis);
  c.addEventListener('pointerleave', skjulTip);
  c.addEventListener('focus', vis);
  c.addEventListener('blur', skjulTip);
  g.append(c);
};
document.addEventListener('pointerdown', e => {
  if (!e.target.closest?.('.hit')) skjulTip();
});

const typiskEl = $('typisk');
const taelOp = () => {
  if (ro.matches) {
    typiskEl.textContent = kr(typisk);
    return;
  }
  const t0 = performance.now();
  const trin = t => {
    const f = Math.min(1, (t - t0) / 1100),
      v = Math.round(typisk * (1 - (1 - f) ** 3));
    typiskEl.textContent = `${v} kr.`;
    if (f < 1) requestAnimationFrame(trin);
    else typiskEl.textContent = kr(typisk);
  };
  requestAnimationFrame(trin);
};
taelOp();
const billigst = besog.reduce((a, b) => (b.pris < a.pris ? b : a)),
  dyrest = besog.reduce((a, b) => (b.pris > a.pris ? b : a));
saet(
  $('spaend'),
  `Halvdelen af de ${N} boller kostede mellem `,
  ['b', `${krTal(kvartil(alle, 0.25))} og ${kr(kvartil(alle, 0.75))}`],
  '. Den billigste kostede ',
  ['b', kr(billigst.pris)],
  ` hos ${billigst.navn}, ${billigst.by}. Den dyreste kostede `,
  ['b', kr(dyrest.pris)],
  ` hos ${dyrest.navn}, ${dyrest.by}.`,
);

const prisInput = $('pris'),
  output = $('din-pris');
const valgtPris = Math.round(new URLSearchParams(location.search).get('pris'));
if (valgtPris >= +prisInput.min && valgtPris <= +prisInput.max) prisInput.value = String(valgtPris);
const tegnTjek = () => {
  const v = +prisInput.value,
    box = $('tjek-graf'),
    W = Math.max(280, box.clientWidth);
  output.textContent = kr(v);
  const lo = +prisInput.min,
    hi = +prisInput.max,
    bins = [];
  for (let a = lo; a < hi; a += 5)
    bins.push({
      a,
      p: sorteret(alle.filter(p => (p >= a && p < a + 5) || (a + 5 >= hi && p === hi))),
    });
  const bw = W / bins.length,
    r = 4.5,
    d = 2 * r + 1.6,
    k = Math.max(1, Math.floor((bw - 2) / d)),
    rows = Math.max(...bins.map(b => Math.ceil(b.p.length / k)));
  const H = rows * d + 30,
    base = H - 24,
    x = p => ((p - lo) / (hi - lo)) * W;
  const s = sv('svg', {
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Alle priser som prikker, én pr. bolle',
  });
  s.append(sv('line', { x1: 0, x2: W, y1: base + 2, y2: base + 2, class: 'gitter' }));
  for (const t of [20, 30, 40, 50, 60, 70, 80, 90])
    if (t > lo && t < hi)
      s.append(
        sv('text', { x: x(t), y: H - 6, 'text-anchor': 'middle', class: 'akse' }, `${t} kr.`),
      );
  bins.forEach((b, i) => {
    const x0 = i * bw + (bw - k * d) / 2 + r + 0.8;
    b.p.forEach((p, j) =>
      s.append(
        sv('circle', {
          cx: x0 + (j % k) * d,
          cy: base - Math.floor(j / k) * d - r,
          r,
          class: `prik${p > v ? ' over' : p === v ? ' lige' : ''}`,
        }),
      ),
    );
  });
  s.append(sv('line', { x1: x(v), x2: x(v), y1: 4, y2: base + 6, class: 'din-linje' }));
  box.replaceChildren(s);
  const lt = alle.filter(p => p < v).length,
    gt = alle.filter(p => p > v).length,
    eq = N - lt - gt;
  const dom = $('tjek-dom');
  if (!lt && !eq)
    saet(
      dom,
      'Billigere end ',
      ['b', `alle ${N}`],
      ' boller, Bolle med Ost har betalt for. Hvor har du fundet den?',
    );
  else if (!gt && !eq)
    saet(
      dom,
      'Dyrere end ',
      ['b', `alle ${N}`],
      ' boller, Bolle med Ost har betalt for. Den må have været god.',
    );
  else
    saet(
      dom,
      `Af ${N} boller var `,
      ['b', procent((lt / N) * 100)],
      ' billigere og ',
      ['b', procent((gt / N) * 100)],
      ` dyrere end din${eq ? `, og ${eq} kostede præcis ${krTal(v)} kr` : ''}. ${v <= kvartil(alle, 0.25) ? 'Et godt køb.' : v >= kvartil(alle, 0.75) ? 'Det var en dyr en.' : 'Helt almindeligt.'}`,
    );
};
prisInput.addEventListener('input', tegnTjek);
for (const [id, d] of [
  ['minus', -1],
  ['plus', 1],
])
  $(id).addEventListener('click', () => {
    prisInput.value = String(+prisInput.value + d);
    tegnTjek();
  });

saet($('tid-h'), `Bollen ${steg(bolleAendring)}. Priserne ${steg(aendring('alt'))}.`);
saet(
  $('tid-forklar'),
  `Fra ${A.aar} til ${B.aar} gik den typiske bolle fra `,
  ['b', kr(A.median)],
  ' til ',
  ['b', kr(B.median)],
  `. Havde den fulgt de generelle priser, havde den kostet ${kr(Math.round((A.median * snit('alt', B.aar)) / snit('alt', A.aar)))} i ${B.aar}.${efter.length ? ` ${og(efter.map(a => a.aar))} har kun ${efter.reduce((s, a) => s + a.n, 0)} besøg tilsammen og er derfor stiplet.` : ''}`,
);
const priceFloor = Math.min(20, Math.floor(Math.min(...alle) / 10) * 10),
  priceCeiling = 60,
  aboveCeiling = besog.filter(b => b.pris > priceCeiling);
const upTriangle = (cx, cy) => `M${cx - 4} ${cy + 3.5}L${cx} ${cy - 3.5}L${cx + 4} ${cy + 3.5}Z`;
const rightTriangle = (cx, cy) => `M${cx - 4} ${cy - 4.5}L${cx + 4} ${cy}L${cx - 4} ${cy + 4.5}Z`;
const tegnTid = () => {
  const box = $('tid-graf'),
    W = Math.max(300, box.clientWidth),
    H = W < 520 ? 320 : 360,
    m = { l: 40, r: 10, t: aboveCeiling.length ? 34 : 22, b: 42 };
  const t0 = Date.parse(`${aarene[0]}-01-01T00:00:00`),
    t1 = Date.parse(`${+aarene.at(-1) + 1}-01-01T00:00:00`);
  const x = t => m.l + ((t - t0) / (t1 - t0)) * (W - m.l - m.r);
  const midYear = aar => x(Date.parse(`${aar}-07-01T00:00:00`));
  const y = p =>
    m.t +
    (1 - (Math.min(p, priceCeiling) - priceFloor) / (priceCeiling - priceFloor)) * (H - m.t - m.b);
  const pinY = m.t - 6;
  const s = sv('svg', {
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': `Priser pr. besøg og typisk pris pr. år fra ${aarene[0]} til ${aarene.at(-1)}`,
  });
  for (let p = priceFloor; p <= priceCeiling; p += 10)
    s.append(
      sv('line', { x1: m.l, x2: W - m.r, y1: y(p), y2: y(p), class: 'gitter' }),
      sv('text', { x: m.l - 6, y: y(p) + 4, 'text-anchor': 'end', class: 'akse' }, `${p} kr.`),
    );
  for (const a of perAar) {
    const xa = x(Date.parse(`${a.aar}-01-01T00:00:00`)),
      xb = x(Date.parse(`${+a.aar + 1}-01-01T00:00:00`));
    s.append(sv('line', { x1: xa, x2: xa, y1: m.t, y2: H - m.b, class: 'gitter' }));
    s.append(
      sv(
        'text',
        { x: (xa + xb) / 2, y: H - m.b + 17, 'text-anchor': 'middle', class: 'akse aar' },
        a.aar,
      ),
    );
    s.append(
      sv(
        'text',
        { x: (xa + xb) / 2, y: H - m.b + 31, 'text-anchor': 'middle', class: 'akse' },
        `${a.n} besøg`,
      ),
    );
  }
  const ref = Object.entries(priser.alt.data)
    .filter(([mdr]) => mdr >= `${A.aar}-01`)
    .map(([mdr, v]) => [x(Date.parse(`${mdr}-15T12:00:00`)), y(v * refFaktor), v * refFaktor]);
  const points = perAar.map(a => [midYear(a.aar), y(a.median), a]),
    xA = midYear(A.aar),
    xB = midYear(B.aar),
    between = ([px]) => px >= xA && px <= xB;
  s.append(
    sv('polygon', {
      points: [...points.filter(between), ...ref.filter(between).reverse()]
        .map(([a, b]) => `${a},${b}`)
        .join(' '),
      class: 'gab',
    }),
    sv('polyline', { points: ref.map(([a, b]) => `${a},${b}`).join(' '), class: 'ref' }),
  );
  const prikker = sv('g');
  for (const b of besog) {
    const cx = x(Date.parse(`${b.dato}T12:00:00`));
    prikker.append(
      b.pris > priceCeiling
        ? sv('path', { d: upTriangle(cx, pinY), class: 'besog' })
        : sv('circle', { cx, cy: y(b.pris), r: 3, class: 'besog' }),
    );
  }
  s.append(prikker);
  for (const a of perAar) {
    const dear = aboveCeiling
      .filter(b => b.dato.startsWith(a.aar))
      .map(b => b.pris)
      .sort((p, q) => p - q);
    if (dear.length)
      s.append(
        sv(
          'text',
          { x: midYear(a.aar), y: pinY - 8, 'text-anchor': 'middle', class: 'akse' },
          `${dear.map(krTal).join(', ')} kr.`,
        ),
      );
  }
  points.slice(1).forEach(([x2, y2, a2], i) => {
    const [x1, y1, a1] = points[i];
    s.append(
      sv('line', {
        x1,
        y1,
        x2,
        y2,
        class: `bolle-linje${a1.n < 10 || a2.n < 10 ? ' usikker' : ''}`,
      }),
    );
  });
  points.forEach(([px, py, a], i) => {
    const climbs = j => points[j] && points[j][2].median - a.median > 3,
      anchor = climbs(i + 1) ? 'end' : climbs(i - 1) ? 'start' : 'middle';
    s.append(
      sv('circle', { cx: px, cy: py, r: 5, class: `bolle-punkt${a.n < 10 ? ' usikker' : ''}` }),
      sv(
        'text',
        {
          x: px + { end: 6, start: -6, middle: 0 }[anchor],
          y: py - 11,
          'text-anchor': anchor,
          class: `lbl${a.n < 10 ? ' usikker' : ''}`,
        },
        kr(a.median),
      ),
    );
  });
  const refB = (A.median * snit('alt', B.aar)) / snit('alt', A.aar),
    [ex, ey, ev] = ref.at(-1);
  s.append(
    sv(
      'text',
      { x: xB, y: y(refB) + 18, 'text-anchor': 'middle', class: 'lbl ref-lbl' },
      kr(Math.round(refB)),
    ),
    sv(
      'text',
      { x: ex, y: ey + 18, 'text-anchor': 'end', class: 'lbl ref-lbl' },
      kr(Math.round(ev)),
    ),
  );
  const hits = sv('g');
  for (const b of besog)
    hit(hits, x(Date.parse(`${b.dato}T12:00:00`)), b.pris > priceCeiling ? pinY : y(b.pris), b);
  s.append(hits);
  box.replaceChildren(s);
};

const raekker = [
  ['bolle', 'Bollen med ost', bolleAendring],
  ...Object.keys(priser).map(k => [k, priser[k].navn, aendring(k)]),
].sort((a, b) => b[2] - a[2]);
const top = raekker[0];
saet(
  $('ing-h'),
  top[0] === 'bolle'
    ? 'Bollen steg mere end det, den er lavet af'
    : `${top[1]} steg mere end bollen`,
);
saet(
  $('ing-forklar'),
  `Prisændring fra ${A.aar} til ${B.aar}. Bollen er den typiske pris hos Bolle med Ost. Resten er Danmarks Statistiks prisindeks for hele landet, som gennemsnit over året.`,
);
const maxV = Math.max(...raekker.map(r => r[2]), 1);
const makeBar = (cls, navn, tekst, w) => {
  const rad = el('div', `bj${cls ? ` ${cls}` : ''}`),
    spor = el('div', 'spor'),
    fyld = el('i', 'fyld'),
    tal = el('b', null, tekst);
  spor.append(fyld, tal);
  rad.append(el('span', null, navn), spor);
  return { rad, fyld, tal, w };
};
const bjaelker = raekker.map(([k, navn, v]) =>
  makeBar(k === 'bolle' && 'bolle', navn, pm(v), (Math.max(0, v) / maxV) * 78),
);
$('ing').replaceChildren(...bjaelker.map(b => b.rad));
const fyldBjaelker = bars => {
  for (const b of bars) {
    b.fyld.style.width = `${b.w}%`;
    b.tal.style.left = `${b.w}%`;
  }
};
if (A.kit != null && B.kit != null)
  saet(
    $('kit'),
    'Hele kittet, altså bolle, kaffe og noget sødt, kostede typisk ',
    ['b', kr(A.kit)],
    ` i ${A.aar} og `,
    ['b', kr(B.kit)],
    ` i ${B.aar}.`,
  );

const omr = Object.entries(besog.reduce((o, b) => ((o[b.omr] ||= []).push(b), o), {}))
  .map(([navn, v]) => ({ navn, v, median: median(v.map(b => b.pris)) }))
  .sort((a, b) => a.median - b.median || b.v.length - a.v.length);
const nok = omr.filter(o => o.v.length >= 5);
saet($('omr-h'), `${nok[0].navn} er billigst, ${nok.at(-1).navn} er dyrest`);
const tegnOmr = () => {
  const box = $('omr'),
    rows = [];
  let W = 0;
  for (const o of omr) {
    const rad = el('div', `omr-rad${o.v.length < 5 ? ' faa' : ''}`),
      navn = el('div'),
      strip = el('div');
    navn.append(
      el('b', null, o.navn),
      el('small', null, `${o.v.length} besøg${o.v.length < 5 ? ', få' : ''}`),
    );
    rad.append(navn, strip, el('b', null, kr(o.median)));
    rows.push([rad, strip, o]);
  }
  const skala = el('div', 'omr-skala');
  box.replaceChildren(...rows.map(r => r[0]), skala);
  W = Math.max(80, rows[0][1].clientWidth);
  const x = p =>
    5 + ((Math.min(p, priceCeiling) - priceFloor) / (priceCeiling - priceFloor)) * (W - 10);
  for (const [, strip, o] of rows) {
    const s = sv('svg', {
      viewBox: `0 0 ${W} 26`,
      role: 'img',
      'aria-label': `${o.navn}: typisk ${kr(o.median)}`,
    });
    s.append(sv('line', { x1: 0, x2: W, y1: 13, y2: 13, class: 'gitter' }));
    let pinned = 0;
    const spots = o.v.map((b, j) => [
      b.pris > priceCeiling ? x(priceCeiling) - 9 * pinned++ : x(b.pris),
      13 + ((j % 3) - 1) * 4,
      b,
    ]);
    for (const [cx, cy, b] of spots)
      s.append(
        b.pris > priceCeiling
          ? sv('path', { d: rightTriangle(cx, cy), class: 'prik' })
          : sv('circle', { cx, cy, r: 4, class: 'prik' }),
      );
    s.append(sv('line', { x1: x(o.median), x2: x(o.median), y1: 2, y2: 24, class: 'median' }));
    const hits = sv('g');
    for (const [cx, cy, b] of spots) hit(hits, cx, cy, b);
    s.append(hits);
    strip.replaceChildren(s);
  }
  saet(
    skala,
    ['span', `${priceFloor} kr.`],
    ['span', `${(priceFloor + priceCeiling) / 2} kr.`],
    ['span', `${priceCeiling}${aboveCeiling.length ? '+' : ''} kr.`],
  );
};

const par = besog.filter(b => b.bmo != null);
const mx = par.reduce((s, b) => s + b.pris, 0) / par.length,
  my = par.reduce((s, b) => s + b.bmo, 0) / par.length;
const r =
  par.reduce((s, b) => s + (b.pris - mx) * (b.bmo - my), 0) /
  Math.sqrt(
    par.reduce((s, b) => s + (b.pris - mx) ** 2, 0) *
      par.reduce((s, b) => s + (b.bmo - my) ** 2, 0),
  );
const priceBands = [
  ['Under 30 kr.', 'under 30 kr.', 0, 30],
  ['30-34 kr.', '30-34 kr.', 30, 35],
  ['35-39 kr.', '35-39 kr.', 35, 40],
  ['40-49 kr.', '40-49 kr.', 40, 50],
  ['Fra 50 kr.', '50 kr. eller mere', 50, Infinity],
]
  .map(([label, phrase, from, to]) => {
    const buns = par.filter(b => b.pris >= from && b.pris < to);
    return { label, phrase, to, n: buns.length, good: buns.filter(b => b.bmo >= 5).length };
  })
  .filter(band => band.n);
const goodShare = band => band.good / band.n;
const bestBand = priceBands.reduce((a, band) => (goodShare(band) > goodShare(a) ? band : a)),
  cheapBand = priceBands[0],
  dearerBands = priceBands.filter(band => band.to > bestBand.to);
saet($('vaerdi-h'), `Størst chance for en god bolle til ${bestBand.phrase}`);
saet(
  $('vaerdi-forklar'),
  `En god bolle har her en BMO-score på 5 eller mere. Bjælkerne viser, hvor mange af bollerne i hvert prisleje der var gode.${cheapBand !== bestBand ? ` ${cheapBand.label} var ${cheapBand.good ? `kun ${cheapBand.good}` : 'ingen'} af de ${cheapBand.n} gode.` : ''}${dearerBands.length && dearerBands.every(band => goodShare(band) < goodShare(bestBand)) ? ` Over ${bestBand.to - 1} kr. var de sjældnere gode.` : ''}`,
);
const bandBars = priceBands.map(band =>
  makeBar(
    band === bestBand && 'bedst',
    band.label,
    `${band.good} af ${band.n}`,
    goodShare(band) * 78,
  ),
);
$('vaerdi').replaceChildren(...bandBars.map(b => b.rad));
saet(
  $('korr'),
  `Pris og BMO-score hænger ${Math.abs(r) < 0.3 ? 'kun svagt' : Math.abs(r) < 0.5 ? 'moderat' : 'stærkt'} sammen (korrelation ${komma(r, 2)}).`,
);
const femmere = par
  .filter(b => b.bmo >= 5)
  .sort((a, b) => a.pris - b.pris || b.bmo - a.bmo)
  .slice(0, 6);
$('femmere').replaceChildren(
  ...femmere.map((b, i) => {
    const li = el('li'),
      a = el('a'),
      img = el('img'),
      navn = el('span');
    a.href = `../kort/#${b.slug}`;
    img.src = `../assets/bun-${(i % 6) + 1}.svg`;
    img.alt = '';
    img.width = 42;
    img.height = 30;
    navn.append(el('b', null, b.navn), el('small', null, `${b.by}, ${dato(b.dato)}`));
    a.append(img, navn, el('em', null, komma(b.bmo)), el('strong', null, kr(b.pris)));
    li.append(a);
    return li;
  }),
);

const kilde = $('kilde'),
  link = el('a', null, 'Danmarks Statistik, forbrugerprisindeks (tabel PRIS01)');
link.href = 'https://www.statistikbanken.dk/PRIS01';
link.rel = 'noopener';
kilde.append(
  'Generelle priser: ',
  link,
  `, månedstal fra januar ${A.aar} til ${dato(sidsteMdr)}, hentet ${dato(hentet)}.`,
);
const tabel = $('tabel'),
  hoved = el('tr');
for (const t of [
  'År',
  'Besøg',
  'Typisk pris',
  'Billigst',
  'Dyrest',
  'Hele kittet',
  'Alle priser, indeks',
])
  hoved.append(el('th', null, t));
const thead = el('thead'),
  tbody = el('tbody');
thead.append(hoved);
for (const a of [
  ...perAar,
  {
    aar: 'Alle år',
    n: N,
    median: typisk,
    min: Math.min(...alle),
    max: Math.max(...alle),
    kit: null,
  },
]) {
  const tr = el('tr'),
    idx = snit('alt', a.aar);
  for (const t of [
    a.aar,
    a.n,
    kr(a.median),
    kr(a.min),
    kr(a.max),
    a.kit != null ? kr(a.kit) : '',
    idx != null ? komma(idx) : '',
  ])
    tr.append(el('td', null, String(t)));
  tbody.append(tr);
}
tabel.replaceChildren(thead, tbody);

const tegn = () => {
  tegnTjek();
  tegnTid();
  tegnOmr();
};
tegn();
let rf = 0,
  bredde = innerWidth;
new ResizeObserver(() => {
  if (Math.abs(innerWidth - bredde) < 2) return;
  bredde = innerWidth;
  cancelAnimationFrame(rf);
  rf = requestAnimationFrame(tegn);
}).observe(document.querySelector('main'));
const io = new IntersectionObserver(
  ind => {
    for (const e of ind) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('vist');
      if (e.target.contains($('ing')))
        setTimeout(() => fyldBjaelker(bjaelker), ro.matches ? 0 : 250);
      if (e.target.contains($('vaerdi')))
        setTimeout(() => fyldBjaelker(bandBars), ro.matches ? 0 : 250);
      io.unobserve(e.target);
    }
  },
  { threshold: 0.12 },
);
document.querySelectorAll('.blok').forEach(b => io.observe(b));
const fromMap = () => {
  try {
    const from = new URL(document.referrer);
    return (
      from.origin === location.origin && from.pathname.startsWith('/kort') && history.length > 1
    );
  } catch {
    return false;
  }
};
document.addEventListener('click', e => {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (!e.target.closest('a[href="../kort/"]') || !fromMap()) return;
  e.preventDefault();
  history.back();
});
const homeLink = document.querySelector('.hjem');
document.addEventListener(
  'click',
  e => {
    const link = e.target.closest('a[href]');
    if (!link) return;
    const modified = e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
    homeLink.style.viewTransitionName = !modified && link.matches('[href="/"]') ? 'bmo-logo' : '';
  },
  true,
);
addEventListener('pageshow', e => {
  if (e.persisted) homeLink.style.viewTransitionName = '';
});
