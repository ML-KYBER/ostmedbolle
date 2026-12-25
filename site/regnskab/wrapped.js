import { steder } from '../kort/js/places/place-data.js';
import { setupConsent } from '../assets/js/privacy/consent.js';

setupConsent({ page: 'wrapped' });

const NS = 'http://www.w3.org/2000/svg';
const root = document.documentElement;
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
const tal = v => v.toFixed(1).replace('.', ',');
const heltal = v => Math.round(v).toLocaleString('da-DK');
const dato = s =>
  new Date(`${s}T12:00:00`).toLocaleDateString('da-DK', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
const og = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} og ${a.at(-1)}` : a[0]);
const stort = s => s[0].toUpperCase() + s.slice(1);
const lager = k => {
  try {
    return JSON.parse(localStorage.getItem(k));
  } catch (e) {
    return null;
  }
};
const raa = {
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
const meter = (a, b) => {
  const r = Math.PI / 180,
    h =
      Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
      Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
};
const LAND = {
  Rom: 'Italien',
  Nuuk: 'Grønland',
  Dunkerque: 'Frankrig',
  Paris: 'Frankrig',
  Berlin: 'Tyskland',
  Oaxaca: 'Mexico',
  Bali: 'Indonesien',
};
const DAGE = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];

const besog = steder.flatMap(p =>
  p.besog.map(v => ({
    ...v,
    navn: p.navn,
    by: p.by,
    slug: p.slug,
    lat: p.lat,
    lon: p.lon,
    bun: p.bun,
  })),
);
const N = besog.length;
const foerst = besog.reduce((a, b) => (b.dato < a.dato ? b : a));
const igen = besog
  .filter(b => b.slug === foerst.slug && b.dato > foerst.dato)
  .sort((a, b) => a.dato.localeCompare(b.dato))[0];
const lande = new Set(steder.map(p => LAND[p.by] || 'Danmark')).size;
const prissat = besog.filter(b => b.pris != null),
  brugt = prissat.reduce((s, b) => s + b.pris, 0);
const brugtKit = besog.filter(b => b.prisKit != null).reduce((s, b) => s + b.prisKit, 0);
const byer = Object.entries(besog.reduce((o, b) => ((o[b.by] = (o[b.by] || 0) + 1), o), {})).sort(
  (a, b) => b[1] - a[1],
);
const uge = DAGE.map(
  (_, i) => besog.filter(b => (new Date(`${b.dato}T12:00:00`).getDay() + 6) % 7 === i).length,
);
const dag = uge.indexOf(Math.max(...uge));
const oste = Object.entries(
  besog
    .filter(b => b.ostetype)
    .reduce((o, b) => {
      const k = /vesterhavs/i.test(b.ostetype) ? 'Vesterhavsost' : b.ostetype;
      o[k] = (o[k] || 0) + 1;
      return o;
    }, {}),
).sort((a, b) => b[1] - a[1]);
const scorede = besog.filter(b => b.bmo != null);
const top = Math.max(...scorede.map(b => b.bmo)),
  bedste = scorede.filter(b => b.bmo === top);
const bund = Math.min(...scorede.map(b => b.bmo)),
  vaerste = scorede.find(b => b.bmo === bund);
const billigst = prissat.reduce((a, b) => (b.pris < a.pris ? b : a)),
  dyrest = prissat.reduce((a, b) => (b.pris > a.pris ? b : a));
const KBH = { lat: 55.676, lon: 12.568 };
const fjernest = besog.reduce((a, b) => (meter(KBH, b) > meter(KBH, a) ? b : a)),
  km = meter(KBH, fjernest) / 1000;
const perAar = Object.entries(
  besog.reduce((o, b) => ((o[b.dato.slice(0, 4)] = (o[b.dato.slice(0, 4)] || 0) + 1), o), {}),
).sort();
const rekord = perAar.reduce((a, b) => (b[1] > a[1] ? b : a));
const forste = perAar[0][0],
  sidste = perAar.at(-1)[0];
const type = lager('bmo-bolletype');
const mine = Object.entries(lager('bmo-bedom') || {})
  .map(([slug, v]) => ({ ...v, sted: steder.find(p => p.slug === slug) }))
  .filter(m => m.sted && m.bmo != null)
  .sort((a, b) => b.bmo - a.bmo);

const tael = new WeakMap();
const ind = (node, d = 0, r = 0) => {
  node.classList.add('ind');
  node.style.setProperty('--d', d);
  if (r) node.style.setProperty('--r', `${r}deg`);
  return node;
};
const T = (tag, cls, txt, d, r) => ind(el(tag, cls, txt), d, r);
const tekst = (d, ...dele) => {
  const p = ind(el('p', 'tekst'), d);
  p.append(...dele.map(x => (Array.isArray(x) ? el('b', null, x[0]) : x)));
  return p;
};
const pynt = (n, x, y, s, a, t) => {
  const i = el('img', 'pynt');
  i.src = `../assets/bun-${n}.svg`;
  i.alt = '';
  i.style.left = `${x}%`;
  i.style.top = `${y}%`;
  i.style.setProperty('--s', `${s}cqw`);
  i.style.setProperty('--a', `${a}deg`);
  i.style.setProperty('--t', `${t}s`);
  return i;
};
const taeller = (cls, til, fmt, d, r) => {
  const e = T('p', cls, fmt(til, true), d, r);
  tael.set(e, { til, fmt, d });
  return e;
};
const bun = (n, cls) => {
  const i = el('img', cls);
  i.src = `../assets/bun-${n}.svg`;
  i.alt = '';
  return i;
};
const linkKnap = (tekst, href, alt) => {
  const a = el('a', alt ? 'knap alt' : 'knap', tekst);
  a.href = href;
  return a;
};

const SLIDES = [
  {
    navn: 'Start',
    bg: '#FF632C',
    fg: '#2B1D14',
    manuel: true,
    lav: () => {
      const knap = el('button', 'start-knap', 'Tryk for at starte');
      knap.type = 'button';
      knap.addEventListener('click', () => start());
      return [
        pynt(1, -5, 9, 26, -12, 6),
        pynt(4, -8, 91, 30, 10, 8),
        pynt(5, 66, 76, 32, -8, 7),
        T('p', 'lille', 'Bolle med Ost præsenterer', 0),
        T('h1', 'stor', 'Bolle-', 1, -3),
        T('p', 'stor lang', 'regnskabet', 1.4, -3),
        T('p', 'tekst', `5 år med boller med ost, ${forste} til ${sidste}`, 2),
        ind(knap, 3),
        T('p', 'note', 'Med lyd: Ti ud af ti', 3.4),
      ];
    },
  },
  {
    navn: 'Begyndelsen',
    bg: '#FFB43F',
    fg: '#2B1D14',
    dur: 6500,
    lav: () => [
      pynt(foerst.bun, 60, 76, 36, 8, 7),
      T('p', 'lille', 'Det hele startede', 0),
      T('p', 'stor mellem', dato(foerst.dato), 1, -2),
      tekst(2, 'hos ', [foerst.navn], `, ${foerst.by}.`),
      T(
        'p',
        'note',
        `Bollen fik ${tal(foerst.bmo)}.${igen ? ` Da de kom igen, fik den ${tal(igen.bmo)}.` : ''}`,
        3,
      ),
    ],
  },
  {
    navn: 'Antal',
    bg: '#FF632C',
    fg: '#2B1D14',
    dur: 6000,
    lav: () => [
      pynt(2, 66, 14, 30, -14, 6),
      pynt(3, -6, 78, 34, 12, 8),
      T('p', 'lille', 'Siden da er det blevet til', 0),
      taeller('stor', N, v => heltal(v), 1, -2),
      T('p', 'titel', 'boller med ost', 2),
      T('p', 'note', `På ${steder.length} steder i ${lande} lande.`, 3),
    ],
  },
  {
    navn: 'Kroner',
    bg: '#2B1D14',
    fg: '#FFB43F',
    dur: 7000,
    lav: () => {
      const ore = Math.round((brugt % 1) * 100);
      return [
        T('p', 'lille', 'Det har kostet', 0),
        taeller('stor mellem', Math.floor(brugt), v => `${heltal(Math.floor(v))} kr.`, 1, -2),
        T(
          'p',
          'tekst',
          `${ore ? `og ${ore} øre, ` : ''}for de ${prissat.length} boller, hvor prisen er kendt.`,
          2,
        ),
        T('p', 'note', `Med kaffe og noget sødt blev det til ${heltal(brugtKit)} kr.`, 3),
      ];
    },
  },
  {
    navn: 'Bydelen',
    bg: '#BEDDEB',
    fg: '#2B1D14',
    dur: 7500,
    lav: () => {
      const podie = ind(el('div', 'podie'), 2);
      const tre = byer.slice(0, 3),
        max = tre[0][1];
      for (const [k, farve] of [
        [1, '#FFF9EE'],
        [0, '#FF632C'],
        [2, '#FFB43F'],
      ]) {
        if (!tre[k]) continue;
        const kol = el('div'),
          blok = el('span', null, String(k + 1));
        blok.style.setProperty('--h', `${Math.round((tre[k][1] / max) * 72) + 18}%`);
        blok.style.setProperty('--c', farve);
        blok.style.setProperty('--d', [1, 2, 0][k]);
        kol.append(el('b', null, `${tre[k][0]}, ${tre[k][1]}`), blok);
        podie.append(kol);
      }
      return [
        T('p', 'lille', 'Bollebydelen', 0),
        T('p', 'stor mellem', byer[0][0], 1, -2),
        tekst(1.6, [`${byer[0][1]} boller.`], ' Ingen andre steder er der spist flere.'),
        podie,
      ];
    },
  },
  {
    navn: 'Ugedagen',
    bg: '#FFF9EE',
    fg: '#2B1D14',
    dur: 6500,
    lav: () => {
      const g = ind(el('div', 'uge'), 2),
        max = Math.max(...uge);
      uge.forEach((n, i) => {
        const kol = el('div', i === dag ? 'max' : null),
          bar = el('i');
        bar.style.setProperty('--h', `${Math.max(6, (n / max) * 100)}%`);
        bar.style.setProperty('--d', i);
        kol.append(el('em', null, String(n)), bar, el('small', null, DAGE[i].slice(0, 3)));
        g.append(kol);
      });
      return [
        pynt(6, 70, 14, 26, 12, 6),
        T('p', 'lille', 'Bolledagen er', 0),
        T('p', 'stor', DAGE[dag], 1, -3),
        tekst(1.6, [`${uge[dag]} af ${N}`], ` boller blev spist en ${DAGE[dag]}.`),
        g,
      ];
    },
  },
  {
    navn: 'Osten',
    bg: '#FFE7A0',
    fg: '#2B1D14',
    dur: 7000,
    lav: () => {
      const s = sv('svg', { viewBox: '0 0 220 120', class: 'skive', 'aria-hidden': 'true' });
      s.append(sv('path', { d: 'M20 40 200 22 212 70 186 60 40 84 14 96Z', fill: '#F7C548' }));
      for (const [x, y, r] of [
        [60, 58, 3],
        [96, 46, 2.4],
        [130, 52, 3.2],
        [162, 40, 2.2],
        [178, 54, 2.6],
        [80, 70, 2],
      ])
        s.append(sv('circle', { cx: x, cy: y, r, fill: '#FFF8DC' }));
      const efter = oste.slice(1, 3).map(([n, c]) => `${n} (${c})`);
      return [
        T('p', 'lille', 'Yndlingsosten', 0),
        T('p', 'stor mellem', oste[0][0], 1, -2),
        ind(s, 1.6, -6),
        tekst(2.2, 'På ', [`${oste[0][1]} boller`], '.'),
        T('p', 'note', `Derefter kom ${og(efter)}.`, 3),
      ];
    },
  },
  {
    navn: 'Den bedste',
    bg: '#FF632C',
    fg: '#2B1D14',
    dur: 8000,
    konfetti: true,
    lav: () => {
      const krone = sv('svg', { viewBox: '0 0 64 44', class: 'krone', 'aria-hidden': 'true' });
      krone.append(sv('path', { d: 'M4 14l14 12L32 4l14 22 14-12-6 28H10z' }));
      const v = ind(el('div', 'vindere'), 3);
      for (const b of bedste) {
        const r = el('div'),
          t = el('span');
        t.append(el('b', null, b.navn), `${b.by}, ${dato(b.dato)}`);
        r.append(bun(b.bun), t);
        v.append(r);
      }
      return [
        T('p', 'lille', 'Den bedste bolle', 0),
        ind(krone, 1, -10),
        T('p', 'stor', tal(top), 1.2, -2),
        ...(bedste.length > 1 ? [T('p', 'tekst', 'Delt førsteplads!', 2)] : []),
        v,
      ];
    },
  },
  {
    navn: 'Den værste',
    bg: '#2B1D14',
    fg: '#FFF9EE',
    dur: 7000,
    lav: () => [
      T('p', 'lille', 'Og den værste', 0),
      ind(bun(vaerste.bun, 'trist'), 1),
      T('p', 'stor', tal(bund), 2, 3),
      tekst(3, [vaerste.navn], `, ${vaerste.by}.`),
      T('p', 'note', 'Vi taler ikke mere om det.', 4),
    ],
  },
  {
    navn: 'Billigst og dyrest',
    bg: '#FFF9EE',
    fg: '#2B1D14',
    dur: 7500,
    lav: () => {
      const vippe = ind(el('div', 'vippe'), 2),
        planke = el('div', 'planke');
      for (const [b, n] of [
        [billigst, 6],
        [dyrest, 2],
      ]) {
        const d = el('div');
        d.append(
          bun(n),
          el('b', null, `${heltal(b.pris)} kr.`),
          el('small', null, `${b.navn}, ${b.by}`),
        );
        planke.append(d);
      }
      vippe.append(planke, el('i', 'fod'));
      return [
        T('p', 'lille', 'Billigst og dyrest', 0),
        T('p', 'titel', `Fra ${heltal(billigst.pris)} til ${heltal(dyrest.pris)} kr.`, 1, -2),
        vippe,
        T(
          'p',
          'note',
          `Den dyreste kostede ${tal(dyrest.pris / billigst.pris)} gange så meget som den billigste.`,
          3,
        ),
      ];
    },
  },
  {
    navn: 'Længst væk',
    bg: '#1E2843',
    fg: '#FFD978',
    dur: 8000,
    lav: () => {
      const s = sv('svg', { viewBox: '0 0 300 120', class: 'bue', 'aria-hidden': 'true' });
      const d = 'M30 100Q150-30 270 100';
      s.append(
        sv('path', { d, class: 'linje' }),
        sv('path', { d, class: 'sti', pathLength: 100 }),
        sv('circle', { cx: 30, cy: 100, r: 6 }),
        sv('circle', { cx: 270, cy: 100, r: 6 }),
        sv('text', { x: 30, y: 120, 'text-anchor': 'middle' }, 'KBH'),
        sv('text', { x: 270, y: 120, 'text-anchor': 'middle' }, fjernest.by),
      );
      const sted = fjernest.by === 'Bali' ? 'på Bali' : `i ${fjernest.by}`;
      return [
        T('p', 'lille', 'Den længste tur efter en bolle', 0),
        taeller('stor mellem', km, v => `${heltal(v)} km`, 1, -2),
        ind(s, 1.6),
        tekst(2.2, 'Til ', [fjernest.navn], ` ${sted}.`),
        T(
          'p',
          'note',
          `${/copenhagen/i.test(fjernest.navn) ? 'Ja, den hedder det. ' : ''}Boller med ost i ${lande} lande.`,
          3,
        ),
      ];
    },
  },
  {
    navn: 'År for år',
    bg: '#FFB43F',
    fg: '#2B1D14',
    dur: 8000,
    lav: () => {
      const g = ind(el('div', 'aar'), 2),
        max = rekord[1];
      perAar.forEach(([a, n], i) => {
        const kol = el('div', a === rekord[0] ? 'max' : null),
          bar = el('i');
        bar.style.setProperty('--h', `${Math.max(5, (n / max) * 100)}%`);
        bar.style.setProperty('--d', i);
        kol.append(el('b', null, String(n)), bar, el('small', null, a));
        g.append(kol);
      });
      return [
        T('p', 'lille', 'År for år', 0),
        T('p', 'titel', `${rekord[0]} var\u00a0rekordåret`, 1, -2),
        g,
        tekst(3, [`${rekord[1]} boller`], ' på ét år.'),
        T('p', 'note', 'Næste kapitel skriver vi sammen. Bedøm din næste bolle på kortet.', 3.6),
      ];
    },
  },
  {
    navn: 'Dig',
    bg: '#FF632C',
    fg: '#2B1D14',
    manuel: true,
    lav: () => {
      const ud = [T('p', 'lille', 'Og så dig', 0)],
        knapper = ind(el('div', 'knaprad'), 4);
      if (type?.typeNavn)
        ud.push(
          T('p', 'tekst', 'Din bolletype er', 1),
          T('p', 'titel', type.typeNavn, 1.5, -2),
          T('p', 'note', type.typeTekst, 2),
          tekst(2.6, 'Din bolle: ', [type.navn], `, ${type.pct} % match.`),
        );
      if (mine.length)
        ud.push(
          tekst(
            type ? 3.2 : 1,
            `Du har bedømt ${mine.length} ${mine.length === 1 ? 'bolle' : 'boller'}. Din højeste: `,
            [mine[0].sted.navn],
            `, ${tal(mine[0].bmo)}.`,
          ),
        );
      if (!type?.typeNavn && !mine.length)
        ud.push(
          T('p', 'titel', 'Du mangler din bolle', 1, -2),
          T(
            'p',
            'note',
            'Tag quizzen og find den bolle med ost, der passer til dig. Eller bedøm en, du selv har spist.',
            2,
          ),
        );
      if (!type?.typeNavn) knapper.append(linkKnap('Find din bolle', '../kort/#find-din-bolle'));
      if (type?.slug)
        knapper.append(
          linkKnap(`Bedøm ${type.navn}`, `../kort/#${type.slug}`, Boolean(!type?.typeNavn)),
        );
      else if (!mine.length) knapper.append(linkKnap('Bedøm en bolle', '../kort/', true));
      ud.push(knapper);
      return [pynt(3, 64, 14, 32, -10, 7), ...ud];
    },
  },
  {
    navn: 'Opsummering',
    bg: '#2B1D14',
    fg: '#FFF9EE',
    manuel: true,
    lav: () => {
      const kort = ind(el('div', 'kort-op'), 0, -1.5),
        hoved = el('header'),
        logo = el('img'),
        h = el('span');
      logo.src = '../assets/bmo-logo.webp';
      logo.alt = '';
      h.append(el('b', null, 'Bolleregnskabet'), el('small', null, `${forste} til ${sidste}`));
      hoved.append(logo, h);
      kort.append(hoved);
      for (const [navn, vaerdi, bred] of opsummering()) {
        const c = el('div', bred ? 'bred' : null);
        c.append(el('small', null, navn), el('b', null, vaerdi));
        kort.append(c);
      }
      const knapper = ind(el('div', 'knaprad'), 1),
        del = el('button', 'knap', 'Del billedet'),
        igen = el('button', 'knap alt', 'Se igen');
      del.type = igen.type = 'button';
      del.addEventListener('click', () => delBillede(del));
      igen.addEventListener('click', () => vis(1));
      knapper.append(del, igen, linkKnap('Til kortet', '/kort/', true));
      return [kort, knapper];
    },
  },
];
const opsummering = () => [
  ['Boller med ost', heltal(N)],
  ['Kroner', `${heltal(Math.floor(brugt))} kr.`],
  ['Bollebydelen', byer[0][0]],
  ['Bolledagen', stort(DAGE[dag])],
  ['Yndlingsosten', oste[0][0], true],
  ['Den bedste bolle', `${og(bedste.map(b => b.navn))}, ${tal(top)}`, true],
  ...(type?.typeNavn ? [['Din bolletype', type.typeNavn, true]] : []),
];

const story = $('story'),
  slidesEl = $('slides'),
  barsEl = $('bars'),
  musik = $('musik'),
  lydKnap = $('lyd'),
  pauseKnap = $('pause');
const meta = document.querySelector('meta[name="theme-color"]');
const noder = SLIDES.map(s => {
  const n = el('section', 'slide');
  n.setAttribute('aria-roledescription', 'side');
  n.setAttribute('aria-label', s.navn);
  n.append(...s.lav());
  slidesEl.append(n);
  return n;
});
const bars = SLIDES.slice(1).map((_, k) => {
  const s = el('span'),
    i = el('i');
  i.addEventListener('animationend', () => {
    if (nu === k + 1) gaa(1);
  });
  s.append(i);
  barsEl.append(s);
  return s;
});
let nu = -1,
  pauset = false,
  holdt = false,
  startet = false,
  lyd = raa.get('bmo-lyd') !== '0';

const taelOp = (e, slide) => {
  const { til, fmt, d } = tael.get(e);
  if (ro.matches) {
    e.textContent = fmt(til, true);
    return;
  }
  const t0 = performance.now() + d * 500 + 250;
  e.textContent = fmt(0);
  const f = t => {
    if (nu !== slide) return;
    const k = Math.max(0, Math.min(1, (t - t0) / 1500));
    e.textContent = k === 1 ? fmt(til, true) : fmt(til * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
};
const konfetti = () => {
  if (ro.matches) return;
  const box = el('div', 'konfetti'),
    farver = ['#FFB43F', '#FFF9EE', '#FFE7A0', '#2B1D14', '#F7C548'];
  story.append(box);
  for (let n = 0; n < 60; n++) {
    const d = el('i', n % 3 ? null : 'tri');
    d.style.background = farver[n % farver.length];
    d.style.left = `${50 + (Math.random() - 0.5) * 20}%`;
    d.style.top = '42%';
    box.append(d);
    const a = Math.random() * Math.PI * 2,
      v = 120 + Math.random() * 260;
    d.animate(
      [
        { transform: 'translate(0,0) rotate(0)', opacity: 1 },
        {
          transform: `translate(${Math.cos(a) * v}px,${Math.sin(a) * v - 120}px) rotate(${Math.random() * 600}deg)`,
          opacity: 1,
          offset: 0.45,
        },
        {
          transform: `translate(${Math.cos(a) * v * 1.3}px,${Math.sin(a) * v + 420}px) rotate(${Math.random() * 1000}deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 1900 + Math.random() * 800,
        easing: 'cubic-bezier(.2,.7,.4,1)',
        fill: 'forwards',
      },
    );
  }
  setTimeout(() => box.remove(), 3000);
};
const vis = i => {
  nu = i;
  const s = SLIDES[i],
    f = document.activeElement;
  if (f?.closest('.slide') && !noder[i].contains(f)) f.blur();
  root.style.setProperty('--bg', s.bg);
  root.style.setProperty('--fg', s.fg);
  meta.content = s.bg;
  noder.forEach((n, k) => {
    n.classList.toggle('aktiv', k === i);
    n.inert = k !== i;
  });
  bars.forEach((b, k) => {
    b.className = k < i - 1 ? 'fuld' : '';
  });
  const b = bars[i - 1];
  if (b) {
    if (s.dur) {
      b.style.setProperty('--dur', `${s.dur}ms`);
      void b.offsetWidth;
      b.className = 'koer';
    } else b.className = 'fuld';
  }
  noder[i].querySelectorAll('.ind').forEach(e => {
    if (tael.has(e)) taelOp(e, i);
  });
  if (s.konfetti)
    setTimeout(() => {
      if (nu === i) konfetti();
    }, 1300);
  $('venstre').disabled = i === 0;
  $('hoejre').disabled = i === SLIDES.length - 1;
};
const gaa = d => {
  if (nu === 0 && d > 0) return start();
  const n = nu + d;
  if (n < (startet ? 1 : 0) || n >= SLIDES.length) return;
  vis(n);
};
const fade = til => {
  const t0 = performance.now(),
    fra = musik.volume;
  const f = t => {
    const k = Math.min(1, (t - t0) / 1400);
    musik.volume = Math.min(1, Math.max(0, fra + (til - fra) * k));
    if (k < 1) requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
};
const spil = () => {
  if (!lyd || !startet || document.hidden) return;
  musik.volume = 0;
  musik
    .play()
    .then(() => fade(0.6))
    .catch(() => {});
};
const start = () => {
  startet = true;
  spil();
  vis(1);
};
const saetPause = p => {
  pauset = p;
  pauseKnap.setAttribute('aria-pressed', String(p));
  pauseKnap.setAttribute('aria-label', p ? 'Fortsæt' : 'Pause');
  story.classList.toggle('pauset', p || holdt);
};
lydKnap.setAttribute('aria-pressed', String(lyd));
lydKnap.addEventListener('click', () => {
  lyd = !lyd;
  raa.set('bmo-lyd', lyd ? '1' : '0');
  lydKnap.setAttribute('aria-pressed', String(lyd));
  if (lyd) spil();
  else musik.pause();
});
pauseKnap.addEventListener('click', () => saetPause(!pauset));
$('venstre').addEventListener('click', () => gaa(-1));
$('hoejre').addEventListener('click', () => gaa(1));
let holdT = 0,
  ned = false;
story.addEventListener('pointerdown', e => {
  if (e.target.closest('a,button') || e.button) return;
  ned = true;
  holdT = setTimeout(() => {
    holdt = true;
    story.classList.add('pauset');
  }, 230);
});
const slip = (e, flyt) => {
  clearTimeout(holdT);
  if (!ned) return;
  ned = false;
  if (holdt) {
    holdt = false;
    story.classList.toggle('pauset', pauset);
    return;
  }
  if (!flyt) return;
  const r = story.getBoundingClientRect();
  gaa(e.clientX - r.left < r.width * 0.3 ? -1 : 1);
};
story.addEventListener('pointerup', e => slip(e, true));
story.addEventListener('pointercancel', e => slip(e, false));
story.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') gaa(1);
  else if (e.key === 'ArrowLeft') gaa(-1);
  else if (e.key === 'Escape' && (e.target === document.body || e.target.closest('.ramme')))
    document.getElementById('luk').click();
  else if (e.key === ' ' && !e.target.closest('a,button')) {
    e.preventDefault();
    if (nu === 0) start();
    else saetPause(!pauset);
  }
});
const fraSide = () => {
  try {
    const fra = new URL(document.referrer);
    return fra.origin === location.origin && history.length > 1 ? fra.pathname : '';
  } catch (e) {
    return '';
  }
};
document.addEventListener('click', e => {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const link = e.target.closest('#luk, a[href="/kort/"]'),
    fra = fraSide();
  if (!link) return;
  const back =
    link.id === 'luk'
      ? Boolean(fra)
      : fra.startsWith('/kort') || (fra.startsWith('/indeks') && link.closest('.knapper'));
  if (!back) return;
  e.preventDefault();
  history.back();
});
addEventListener('pagehide', () => {
  try {
    sessionStorage.setItem('bmo-historie', String(Date.now()));
  } catch (e) {}
});
document.addEventListener('visibilitychange', () => {
  story.classList.toggle('pauset', document.hidden || pauset || holdt);
  if (document.hidden) musik.pause();
  else spil();
});

const delBillede = async knap => {
  const tekst = knap.textContent;
  knap.textContent = 'Laver billede…';
  try {
    await Promise.all([
      document.fonts.load('400 120px "Caveat Brush"'),
      document.fonts.load('700 40px "DM Sans"'),
    ]);
    const billede = src =>
      new Promise((ok, nej) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = nej;
        i.src = src;
      });
    const [logo, b1, b2] = await Promise.all(
      ['../assets/bmo-logo.webp', '../assets/bun-1.svg', '../assets/bun-4.svg'].map(billede),
    );
    const c = el('canvas'),
      g = c.getContext('2d');
    c.width = 1080;
    c.height = 1920;
    g.fillStyle = '#FF632C';
    g.fillRect(0, 0, 1080, 1920);
    const tegnBun = (img, x, y, w, a) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.drawImage(img, -w / 2, -w * 0.355, w, w * 0.71);
      g.restore();
    };
    tegnBun(b1, 900, 190, 360, -0.2);
    tegnBun(b2, 925, 1790, 300, -0.12);
    g.save();
    g.beginPath();
    g.arc(160, 200, 90, 0, Math.PI * 2);
    g.closePath();
    g.lineWidth = 8;
    g.strokeStyle = '#2B1D14';
    g.stroke();
    g.clip();
    g.drawImage(logo, 70, 110, 180, 180);
    g.restore();
    g.fillStyle = '#2B1D14';
    g.font = '400 190px "Caveat Brush"';
    g.save();
    g.translate(80, 520);
    g.rotate(-0.04);
    g.fillText('Bolle-', 0, 0);
    g.fillText('regnskabet', 0, 175);
    g.restore();
    g.font = '700 44px "DM Sans"';
    g.fillText(`${forste} til ${sidste}`, 90, 790);
    const rader = [];
    for (const r of opsummering()) {
      const sidst = rader.at(-1);
      if (!r[2] && sidst?.length === 1 && !sidst[0][2]) sidst.push(r);
      else rader.push([r]);
    }
    const rk = [90, 880, 900, 84 + rader.length * 140];
    g.fillStyle = '#2B1D14';
    g.beginPath();
    g.roundRect(rk[0] + 18, rk[1] + 18, rk[2], rk[3], 48);
    g.fill();
    g.fillStyle = '#FFF9EE';
    g.beginPath();
    g.roundRect(...rk, 48);
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = '#2B1D14';
    g.stroke();
    let y = rk[1] + 96;
    for (const rad of rader) {
      rad.forEach(([navn, vaerdi], k) => {
        const x = rk[0] + 56 + k * 420,
          w = rad.length > 1 ? 380 : rk[2] - 112;
        g.fillStyle = '#6B5A4C';
        g.font = '700 30px "DM Sans"';
        g.fillText(navn.toUpperCase(), x, y);
        g.fillStyle = '#2B1D14';
        g.font = '400 74px "Caveat Brush"';
        let v = vaerdi;
        while (g.measureText(v).width > w && v.length > 4) v = `${v.slice(0, -2)}…`;
        g.fillText(v, x, y + 72);
      });
      y += 140;
    }
    g.fillStyle = '#2B1D14';
    g.font = '700 40px "DM Sans"';
    g.fillText('ostmedbolle.dk/regnskab', 90, 1800);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
    const fil = new File([blob], 'bolleregnskabet.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [fil] }))
      await navigator.share({ files: [fil], title: 'Bolleregnskabet' });
    else {
      const a = el('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'bolleregnskabet.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    knap.textContent = tekst;
  } catch (e) {
    knap.textContent = e?.name === 'AbortError' ? tekst : 'Det gik ikke';
    if (e?.name !== 'AbortError')
      setTimeout(() => {
        knap.textContent = tekst;
      }, 2000);
  }
};

vis(0);
