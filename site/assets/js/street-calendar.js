const DAYS = ['nytaar', 'fastelavn', 'paaske', 'sankthans'];
const SVG = 'http://www.w3.org/2000/svg';
const SIZES = {
  wimpel: [24, 32],
  festhat: [30, 44],
  'fyrvaerk-a': [160, 160],
  'fyrvaerk-b': [160, 160],
  tonde: [120, 150],
  fastelavnsbolle: [40, 34],
  fastelavnsris: [70, 150],
  paaskelilje: [50, 90],
  'paaskelilje-lukket': [50, 90],
  paaskeaeg: [28, 36],
  baal: [170, 150],
  'baal-ild': [170, 150],
  gnist: [10, 10],
};
const COLORS = ['#FF632C', '#FFB43F', '#7CC8F2', '#FF9AC8'];

export const easterSunday = year => {
  const a = year % 19,
    b = Math.floor(year / 100),
    c = year % 100,
    d = Math.floor(b / 4),
    e = b % 4,
    f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4),
    k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451),
    month = Math.floor((h + l - 7 * m + 114) / 31),
    day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
};

export const dayFor = (year, month, day) => {
  if ((month === 12 && day === 31) || (month === 1 && day === 1)) return 'nytaar';
  if (month === 6 && day === 23) return 'sankthans';
  const easter = easterSunday(year),
    easterDay = Date.UTC(year, easter.month - 1, easter.day) / 864e5,
    today = Date.UTC(year, month - 1, day) / 864e5;
  if (today >= easterDay - 49 && today <= easterDay - 48) return 'fastelavn';
  if (today >= easterDay - 7 && today <= easterDay + 1) return 'paaske';
  return null;
};

const copenhagenDate = now => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Copenhagen',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    })
      .formatToParts(now)
      .map(part => [part.type, +part.value]),
  );
  return [parts.year, parts.month, parts.day];
};

export const todaysDay = (now = new Date(), search = '') => {
  const wish = new URLSearchParams(search).get('dag');
  return DAYS.includes(wish) ? wish : dayFor(...copenhagenDate(now));
};

const make = (name, attributes = {}, parent) => {
  const element = document.createElementNS(SVG, name);
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
  parent?.append(element);
  return element;
};

const box = (className, parent) => {
  const element = document.createElement('div');
  element.className = className;
  element.setAttribute('aria-hidden', 'true');
  parent.append(element);
  return element;
};

export function dressStreet({ now = new Date(), search = location.search } = {}) {
  const section = document.querySelector('section.gade');
  const day = todaysDay(now, search);
  if (!section || !day || section.dataset.kalender) return null;
  const strip = section.querySelector('.gade-strip');
  const list = section.querySelector('.univers-kort');
  const skyline = section.querySelector('.gade-skyline');
  const art = section.querySelector('use[href*="gade.svg"]')?.getAttribute('href').split('#')[0];
  if (!strip || !list || !skyline || !art) return null;
  section.dataset.kalender = day;
  section.classList.add(`dag-${day}`);

  const sky = document.createElement('div');
  sky.className = 'kal-himmel';
  sky.setAttribute('aria-hidden', 'true');
  skyline.after(sky);
  const street = box('kal-gade', strip);

  const icon = (parent, id, className) => {
    const [width, height] = SIZES[id];
    const svg = make('svg', { viewBox: `0 0 ${width} ${height}`, class: className }, parent);
    make('use', { href: `${art}#${id}` }, svg);
    return svg;
  };
  const place = (element, x, y, width, height, turn = 0) => {
    element.style.left = `${x.toFixed(1)}px`;
    element.style.top = `${y.toFixed(1)}px`;
    element.style.width = `${width.toFixed(1)}px`;
    element.style.height = `${height.toFixed(1)}px`;
    if (turn) element.style.rotate = `${turn}deg`;
  };
  const tint = (element, color) => element.style.setProperty('--kal-a', color);

  const measure = () => {
    const stripBox = strip.getBoundingClientRect();
    const shift = stripBox.left - strip.scrollLeft;
    const lis = [...list.children];
    const rects = lis.map(li => li.getBoundingClientRect());
    const house = rects[1] || rects[0];
    const w = house.width;
    const lamps = [...section.querySelectorAll('.gade-pynt .lygte')]
      .map(lamp => lamp.getBoundingClientRect())
      .filter(rect => rect.width > 0)
      .map(rect => ({
        x: rect.left - shift + rect.width / 2,
        top: rect.top - stripBox.top + rect.height * 0.05,
      }))
      .sort((a, b) => a.x - b.x);
    const gaps = rects
      .slice(0, -1)
      .map((rect, i) => ({ x: (rect.right + rects[i + 1].left) / 2 - shift, index: i }));
    const furniture = [...section.querySelectorAll('.gade-pynt .pynt')]
      .filter(item => !item.classList.contains('lygte'))
      .map(item => item.getBoundingClientRect())
      .filter(rect => rect.width > 0)
      .map(rect => ({
        x: rect.left - shift + rect.width / 2,
        y: rect.top - stripBox.top,
        w: rect.width,
      }));
    const doors = [...list.querySelectorAll('.doerblad, a.sal, a.kortknap')]
      .map(door => door.getBoundingClientRect())
      .map(rect => [rect.left - shift - 4, rect.right - shift + 4]);
    const ground = strip.clientHeight - section.querySelector('.gade-jord').offsetHeight;
    const castle = {
      x: rects[0].left - shift,
      w: rects[0].width,
      h: rects[0].height,
    };
    return {
      w,
      lamps,
      gaps,
      furniture,
      doors,
      ground,
      castle,
      pavement: strip.clientHeight - ground,
    };
  };

  const mast = (m, lamp) => {
    const height = m.w * 0.27;
    const svg = make('svg', { class: 'kal-ting kal-stang' });
    street.append(svg);
    svg.setAttribute('viewBox', '0 0 12 100');
    make(
      'path',
      {
        d: 'M6,100L6,6',
        stroke: 'var(--blaek)',
        'stroke-width': 3,
        fill: 'none',
        'stroke-linecap': 'round',
      },
      svg,
    );
    make(
      'circle',
      { cx: 6, cy: 5, r: 4, fill: '#FFB43F', stroke: 'var(--blaek)', 'stroke-width': 2 },
      svg,
    );
    place(svg, lamp.x - 6, lamp.top - height + 4, 12, height + 4);
    return { x: lamp.x, y: lamp.top - height + 5 };
  };

  const curls = (m, point) =>
    [-9, 0, 9].forEach((offset, i) => {
      const length = m.w * (0.16 + i * 0.05);
      const svg = make('svg', { class: 'kal-ting kal-krusning' });
      street.append(svg);
      svg.setAttribute('viewBox', `0 0 24 ${length}`);
      const d = `M12,0${Array.from({ length: Math.ceil(length / 14) }, (_, k) => `q${k % 2 ? -7 : 7},7 0,14`).join('')}`;
      make(
        'path',
        { d, fill: 'none', stroke: 'var(--blaek)', 'stroke-width': 6.4, 'stroke-linecap': 'round' },
        svg,
      );
      make(
        'path',
        {
          d,
          fill: 'none',
          stroke: COLORS[(i + 1) % 4],
          'stroke-width': 3.2,
          'stroke-linecap': 'round',
        },
        svg,
      );
      place(svg, point.x - 12 + offset, point.y, 24, length);
    });

  const swag = (m, from, to, drawing) => {
    const dx = to.x - from.x;
    const sag = Math.min(Math.max(dx * 0.04, 8), m.w * 0.07);
    const pad = m.w * 0.12;
    const svg = make('svg', { class: 'kal-ting kal-snor' });
    street.append(svg);
    svg.setAttribute('viewBox', `0 0 ${dx} ${sag + pad}`);
    const at = t => [t * dx, 4 * sag * t * (1 - t)];
    make(
      'path',
      {
        d: `M0,0Q${dx / 2},${sag * 2} ${dx},0`,
        fill: 'none',
        stroke: 'var(--blaek)',
        'stroke-width': 2.4,
      },
      svg,
    );
    place(svg, from.x, from.y, dx, sag + pad);
    drawing(svg, at, dx, from.x);
  };

  const flags = (m, svg, at, dx, left) => {
    const fw = m.w * 0.07,
      count = Math.max(2, Math.floor(dx / (m.w * 0.12)));
    for (let i = 1; i < count; i++) {
      const t = i / count,
        [x, y] = at(t),
        skip = !clearOfDoors(m, left + x, fw / 2),
        slope =
          (Math.atan2(8 * (0.5 - t) * Math.min(Math.max(dx * 0.04, 8), m.w * 0.07), dx) * 180) /
          Math.PI;
      if (skip) continue;
      const use = make(
        'use',
        {
          href: `${art}#wimpel`,
          width: fw,
          height: fw * 1.33,
          transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(-slope).toFixed(1)}) translate(${(-fw / 2).toFixed(1)} 0)`,
        },
        svg,
      );
      tint(use, COLORS[i % 4]);
    }
  };

  const buns = (m, svg, at, dx, left) => {
    const bw = m.w * 0.13,
      count = Math.max(1, Math.floor(dx / (m.w * 0.2)));
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1),
        [x, y] = at(t);
      if (!clearOfDoors(m, left + x, bw / 2 + 4)) continue;
      make(
        'use',
        {
          href: `${art}#fastelavnsbolle`,
          width: bw,
          height: bw * 0.85,
          transform: `translate(${(x - bw / 2).toFixed(1)} ${(y + 2).toFixed(1)})`,
        },
        svg,
      );
    }
  };

  const clearOfDoors = (m, x, half) =>
    m.doors.every(([left, right]) => x + half < left || x - half > right);

  const nearestGap = (m, x) =>
    m.gaps.reduce((best, gap) => (Math.abs(gap.x - x) < Math.abs(best.x - x) ? gap : best));

  const dressers = {
    nytaar(m) {
      const points = m.lamps.map(lamp => mast(m, lamp));
      points.forEach(point => curls(m, point));
      points
        .slice(0, -1)
        .forEach((from, i) =>
          swag(m, from, points[i + 1], (svg, at, dx, left) => flags(m, svg, at, dx, left)),
        );
      m.furniture.slice(0, 6).forEach((item, i) => {
        const hw = Math.min(item.w * 0.6, m.w * 0.09) || m.w * 0.07;
        const svg = icon(street, 'festhat', 'kal-ting kal-hat');
        place(svg, item.x - hw / 2, item.y - hw * 1.3, hw, hw * 1.47, (i % 2 ? 1 : -1) * 12);
      });
      const bursts = [
        ['6%', '16%', COLORS[1], '0s', 'a'],
        ['24%', '30%', COLORS[3], '2.4s', 'b'],
        ['78%', '14%', COLORS[2], '4.6s', 'a'],
        ['90%', '34%', COLORS[0], '7s', 'b'],
        ['64%', '36%', COLORS[1], '9.4s', 'a'],
        ['14%', '40%', COLORS[2], '11.6s', 'b'],
      ];
      if (!sky.firstChild)
        bursts.forEach(([x, y, color, delay, kind]) => {
          const svg = icon(sky, `fyrvaerk-${kind}`, 'kal-burst');
          svg.style.setProperty('--x', x);
          svg.style.setProperty('--y', y);
          svg.style.setProperty('--d', delay);
          tint(svg, color);
        });
    },
    fastelavn(m) {
      const points = m.lamps.map(lamp => mast(m, lamp));
      const barrelPair = Math.min(1, points.length - 2);
      points.slice(0, -1).forEach((from, i) => {
        const to = points[i + 1];
        if (i === barrelPair) {
          const gap = nearestGap(m, (from.x + to.x) / 2);
          const bw = m.w * 0.22,
            top = Math.min(from.y, to.y) + m.w * 0.07;
          const ropes = make('svg', { class: 'kal-ting kal-snor' });
          street.append(ropes);
          const width = to.x - from.x;
          ropes.setAttribute('viewBox', `0 0 ${width} ${m.w * 0.1}`);
          make(
            'path',
            {
              d: `M0,${from.y - top + m.w * 0.01}L${gap.x - from.x},${m.w * 0.075}L${width},${to.y - top + m.w * 0.01}`,
              fill: 'none',
              stroke: 'var(--blaek)',
              'stroke-width': 2.4,
              'stroke-linejoin': 'round',
            },
            ropes,
          );
          place(ropes, from.x, top - m.w * 0.01, width, m.w * 0.1);
          const barrel = icon(street, 'tonde', 'kal-ting kal-tonde');
          place(barrel, gap.x - bw / 2, top + m.w * 0.02, bw, bw * 1.25);
        } else swag(m, from, to, (svg, at, dx, left) => buns(m, svg, at, dx, left));
      });
      const heightRis = m.castle.w * 0.18;
      const twigs = icon(street, 'fastelavnsris', 'kal-ting kal-ris');
      place(
        twigs,
        m.castle.x + m.castle.w * 0.13,
        m.ground + m.pavement * 0.22 - heightRis,
        heightRis * 0.47,
        heightRis,
      );
    },
    paaske(m) {
      const pot = (x, size, extra = '') => {
        ['paaskelilje', 'paaskelilje-lukket'].forEach((id, i) => {
          const svg = icon(street, id, `kal-ting kal-blomst ${i ? 'lukket' : 'aaben'} ${extra}`);
          place(svg, x - size * 0.28, m.ground + m.pavement * 0.2 - size, size * 0.56, size);
        });
      };
      m.gaps.slice(1).forEach((gap, i) => {
        if (i % 2 === 0) pot(gap.x + m.w * 0.05, m.w * 0.2);
      });
      [0.05, 0.1, 0.15, 0.2, 0.44, 0.47, 0.5]
        .filter(k => clearOfDoors(m, m.castle.x + m.castle.w * k, m.castle.w * 0.03))
        .forEach(k => pot(m.castle.x + m.castle.w * k, m.castle.w * 0.1));
      const eggSpots = [
        0.03, 0.08, 0.14, 0.2, 0.4, 0.45, 0.5, 0.54, 0.61, 0.655, 0.69, 0.78, 0.82, 0.9, 0.94,
      ];
      eggSpots
        .filter(k => clearOfDoors(m, m.castle.x + m.castle.w * k, m.castle.w * 0.016))
        .slice(0, 9)
        .forEach((k, i) => {
          const size = m.castle.w * 0.026;
          const egg = icon(street, 'paaskeaeg', 'kal-ting kal-aeg');
          tint(egg, COLORS[(i + 3) % 4]);
          place(
            egg,
            m.castle.x + m.castle.w * k,
            m.ground - size * 1.1,
            size * 0.78,
            size * 1.1,
            ((i % 3) - 1) * 14,
          );
        });
    },
    sankthans() {
      if (sky.firstChild) return;
      const wrap = box('kal-baal', sky);
      box('kal-glow', wrap);
      box('kal-odde', wrap);
      icon(wrap, 'baal', 'kal-bunke');
      icon(wrap, 'baal-ild', 'kal-ild');
      for (let i = 0; i < 7; i++) {
        const spark = icon(wrap, 'gnist', 'kal-gnist');
        spark.style.setProperty('--i', i);
      }
    },
  };

  const build = () => {
    street.replaceChildren();
    dressers[day](measure());
  };
  build();

  const wrap = sky.querySelector('.kal-baal');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const follow = event => {
    if (wrap && !still.matches) wrap.style.translate = `${(-event.detail.p * 0.28).toFixed(1)}px 0`;
  };
  section.addEventListener('gade:skridt', follow);
  let timer = 0;
  new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(build, 120);
  }).observe(section);
  document.addEventListener('visibilitychange', () =>
    section.classList.toggle('kal-stille', document.hidden),
  );
  section.classList.toggle('kal-stille', document.hidden);
  return { day };
}
