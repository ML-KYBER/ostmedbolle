const NS = 'http://www.w3.org/2000/svg';
const PANEL_LIMIT = 16;
const BAR_ROW = 46;
const TOGGLES = [
  ['count', 'Antal steder'],
  ['medianPris', 'Medianpris'],
];

const number = (value, decimals = 0) =>
  value.toLocaleString('da-DK', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

const svgNode = (tag, attributes, parent, text) => {
  const node = document.createElementNS(NS, tag);
  for (const key in attributes) node.setAttribute(key, attributes[key]);
  if (text != null) node.textContent = text;
  parent?.append(node);
  return node;
};

const htmlNode = (tag, className, text, parent) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  parent?.append(node);
  return node;
};

const median = values => {
  const sorted = [...values].sort((a, b) => a - b),
    n = sorted.length;
  return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
};

const niceTicks = (low, high, wanted = 5) => {
  const rough = (high - low) / wanted || 1,
    power = 10 ** Math.floor(Math.log10(rough)),
    step = [1, 2, 5, 10].map(m => m * power).find(s => s >= rough);
  const ticks = [];
  for (let t = Math.floor(low / step) * step; t < high + step; t += step) {
    ticks.push(Math.round(t * 1000) / 1000);
    if (t >= high) break;
  }
  return ticks;
};

const tableOf = (parent, headers, rows) => {
  const details = htmlNode('details', 'kurve-tabel', null, parent);
  htmlNode('summary', '', 'Som tabel', details);
  const table = htmlNode('table', '', null, details),
    headRow = htmlNode('tr', '', null, htmlNode('thead', '', null, table));
  for (const header of headers) htmlNode('th', '', header, headRow).scope = 'col';
  const body = htmlNode('tbody', '', null, table);
  for (const row of rows) {
    const tr = htmlNode('tr', '', null, body);
    row.forEach(cell => htmlNode('td', '', cell, tr));
  }
  return body;
};

let tipCount = 0;

const makeTooltip = section => {
  const tip = htmlNode('div', 'kurve-tip', null, section);
  tip.setAttribute('role', 'tooltip');
  tip.id = `kurve-tip-${tipCount++}`;
  tip.hidden = true;
  let owner = null;
  const hide = () => {
    tip.hidden = true;
    owner?.removeAttribute('aria-describedby');
    owner = null;
  };
  const show = (mark, lines) => {
    tip.replaceChildren();
    lines.forEach((line, index) => htmlNode(index ? 'span' : 'strong', '', line, tip));
    tip.hidden = false;
    owner?.removeAttribute('aria-describedby');
    owner = mark;
    mark.setAttribute('aria-describedby', tip.id);
    const base = section.getBoundingClientRect(),
      box = mark.getBoundingClientRect(),
      width = tip.offsetWidth,
      left = box.left - base.left + box.width / 2 - width / 2;
    tip.style.left = `${Math.max(4, Math.min(left, base.width - width - 4))}px`;
    const above = box.top - base.top - tip.offsetHeight - 8;
    tip.style.top = `${above < 0 ? box.bottom - base.top + 8 : above}px`;
  };
  const bind = (mark, lines) => {
    mark.setAttribute('tabindex', '-1');
    mark.setAttribute('aria-label', lines.join(', '));
    if (mark.localName !== 'a') mark.setAttribute('role', 'img');
    mark.addEventListener('pointerenter', () => show(mark, lines));
    mark.addEventListener('pointerleave', hide);
    mark.addEventListener('focus', () => show(mark, lines));
    mark.addEventListener('blur', hide);
    mark.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse') return;
      mark.dataset.armed = owner === mark ? '' : '1';
      show(mark, lines);
    });
    mark.addEventListener('click', event => {
      if (mark.dataset.armed) {
        event.preventDefault();
        mark.dataset.armed = '';
      }
    });
  };
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') hide();
  });
  document.addEventListener('pointerdown', event => {
    if (!section.contains(event.target) || !event.target.closest('.kurve-mark')) hide();
  });
  return { bind, hide };
};

const ARROW_STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

const markList = host => [...host.querySelectorAll('.kurve-mark')];

const setTabStop = (marks, stop) =>
  marks.forEach(mark => mark.setAttribute('tabindex', mark === stop ? '0' : '-1'));

const makeRoving = host => {
  host.addEventListener('focusin', event => {
    const mark = event.target.closest?.('.kurve-mark');
    if (mark) setTabStop(markList(host), mark);
  });
  host.addEventListener('keydown', event => {
    const marks = markList(host),
      index = marks.indexOf(event.target.closest?.('.kurve-mark'));
    if (index < 0) return;
    const target =
      event.key === 'Home'
        ? marks[0]
        : event.key === 'End'
          ? marks.at(-1)
          : marks[index + (ARROW_STEPS[event.key] ?? 0)];
    if (!target || target === marks[index]) return;
    event.preventDefault();
    setTabStop(marks, target);
    target.focus();
  });
};

const halfYearAverages = series => {
  const buckets = new Map();
  for (const [month, value] of series) {
    const period = `${month.slice(0, 4)} H${Number(month.slice(5)) <= 6 ? 1 : 2}`;
    if (!buckets.has(period)) buckets.set(period, []);
    buckets.get(period).push(value);
  }
  return new Map(
    [...buckets].map(([period, values]) => [
      period,
      values.reduce((sum, v) => sum + v, 0) / values.length,
    ]),
  );
};

const inflationRows = (market, cpi) => {
  const periods = market.index.filter(row => row.medianPris != null),
    base = periods[0]?.medianPris,
    bread = cpi?.hentet && cpi.serier?.broed ? halfYearAverages(cpi.serier.broed) : null,
    breadBase = bread?.get(periods[0]?.period);
  return periods.map(row => ({
    period: row.period,
    bolle: (row.medianPris / base) * 100,
    brod: breadBase && bread.has(row.period) ? (bread.get(row.period) / breadBase) * 100 : null,
  }));
};

const drawInflation = (host, width, rows, tooltip, hasBread) => {
  const narrow = width < 480,
    margin = { l: 38, r: hasBread ? (narrow ? 104 : 112) : 16, t: 14, b: 30 },
    height = Math.max(240, Math.min(380, width * 0.55)),
    plotW = width - margin.l - margin.r,
    plotH = height - margin.t - margin.b,
    values = rows.flatMap(row => [row.bolle, row.brod]).filter(v => v != null),
    ticks = niceTicks(Math.min(...values) - 2, Math.max(...values) + 2, 5),
    low = ticks[0],
    high = ticks.at(-1),
    x = i => margin.l + (rows.length > 1 ? (i / (rows.length - 1)) * plotW : plotW / 2),
    y = v => margin.t + (1 - (v - low) / (high - low)) * plotH;
  const svg = svgNode('svg', { viewBox: `0 0 ${width} ${height}`, role: 'group' }, host);
  svg.setAttribute(
    'aria-label',
    'Linjediagram: bollens pris og brødpriserne i Danmark, første halvår = 100',
  );
  for (const tick of ticks) {
    svgNode(
      'line',
      { class: 'kurve-gitter', x1: margin.l, x2: width - margin.r, y1: y(tick), y2: y(tick) },
      svg,
    );
    svgNode(
      'text',
      { class: 'kurve-akse', x: margin.l - 6, y: y(tick) + 4, 'text-anchor': 'end' },
      svg,
      number(tick),
    );
  }
  const narrowAxis = width < 600,
    step = Math.ceil((rows.length * 56) / plotW);
  rows.forEach((row, i) => {
    if (narrowAxis ? row.period.endsWith('H1') : i % step === 0)
      svgNode(
        'text',
        {
          class: 'kurve-akse',
          x: x(i),
          y: height - 8,
          'text-anchor': 'middle',
        },
        svg,
        narrowAxis
          ? width < 400
            ? `’${row.period.slice(2, 4)}`
            : row.period.slice(0, 4)
          : row.period,
      );
  });
  const line = (key, className, label) => {
    const points = rows
      .map((row, i) => [x(i), row[key] == null ? null : y(row[key])])
      .filter(p => p[1] != null);
    svgNode(
      'path',
      {
        class: `kurve-linje ${className}`,
        d: points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(''),
      },
      svg,
    );
    return points.length ? { points, label, className } : null;
  };
  const drawn = [line('bolle', 'kurve-bolle', 'Bollen')];
  if (hasBread) drawn.push(line('brod', 'kurve-brod', 'Brød i Danmark'));
  drawn.splice(0, drawn.length, ...drawn.filter(Boolean));
  const ends = drawn.map(d => ({ ...d, ey: d.points.at(-1)[1] })).sort((a, b) => a.ey - b.ey);
  for (let i = 1; i < ends.length; i++) ends[i].ey = Math.max(ends[i].ey, ends[i - 1].ey + 15);
  for (const end of ends)
    svgNode(
      'text',
      { class: 'kurve-etiket', x: width - margin.r + 8, y: end.ey + 4 },
      svg,
      end.label,
    );
  rows.forEach((row, i) => {
    for (const [key, className, name] of [
      ['bolle', 'kurve-bolle', 'Bollen'],
      ['brod', 'kurve-brod', 'Brød i Danmark'],
    ]) {
      if (row[key] == null) continue;
      const dot = svgNode(
        'circle',
        { class: `kurve-punkt kurve-mark ${className}`, cx: x(i), cy: y(row[key]), r: 4.5 },
        svg,
      );
      tooltip.bind(dot, [row.period, `${name}: ${number(row[key], 1)}`]);
    }
  });
};

const drawScatter = (host, width, tickers, medianKurs, medianPris, tooltip) => {
  const narrow = width < 480,
    margin = { l: 44, r: 12, t: 12, b: 40 },
    height = Math.max(300, Math.min(520, width * 0.8)),
    plotW = width - margin.l - margin.r,
    plotH = height - margin.t - margin.b,
    scores = tickers.map(t => t.kurs),
    xLow = Math.floor(Math.min(...scores) * 2) / 2 - 0.25,
    xHigh = Math.ceil(Math.max(...scores) * 2) / 2 + 0.25,
    yHigh = Math.ceil((Math.max(...tickers.map(t => t.pris)) * 1.08) / 10) * 10,
    yTicks = niceTicks(0, yHigh, 5).filter(t => t <= yHigh),
    x = v => margin.l + ((v - xLow) / (xHigh - xLow)) * plotW,
    y = v => margin.t + (1 - v / yHigh) * plotH;
  const svg = svgNode('svg', { viewBox: `0 0 ${width} ${height}`, role: 'group' }, host);
  svg.setAttribute('aria-label', 'Punktdiagram: kurs mod pris for hvert sted');
  for (const tick of yTicks) {
    svgNode(
      'line',
      { class: 'kurve-gitter', x1: margin.l, x2: width - margin.r, y1: y(tick), y2: y(tick) },
      svg,
    );
    svgNode(
      'text',
      { class: 'kurve-akse', x: margin.l - 6, y: y(tick) + 4, 'text-anchor': 'end' },
      svg,
      number(tick),
    );
  }
  for (let k = Math.ceil(xLow); k <= xHigh; k++)
    svgNode(
      'text',
      { class: 'kurve-akse', x: x(k), y: height - 22, 'text-anchor': 'middle' },
      svg,
      number(k),
    );
  svgNode(
    'text',
    { class: 'kurve-akse', x: margin.l + plotW / 2, y: height - 4, 'text-anchor': 'middle' },
    svg,
    'Kurs (BMO-point)',
  );
  svgNode('text', { class: 'kurve-akse', x: margin.l - 6, y: 8, 'text-anchor': 'end' }, svg, 'kr.');
  svgNode(
    'line',
    {
      class: 'kurve-median',
      x1: x(medianKurs),
      x2: x(medianKurs),
      y1: margin.t,
      y2: margin.t + plotH,
    },
    svg,
  );
  svgNode(
    'line',
    {
      class: 'kurve-median',
      x1: margin.l,
      x2: width - margin.r,
      y1: y(medianPris),
      y2: y(medianPris),
    },
    svg,
  );
  const label = (text, anchor, px, py) =>
    svgNode('text', { class: 'kurve-kvadrant', x: px, y: py, 'text-anchor': anchor }, svg, text);
  label('Dyr skuffelse', 'start', margin.l + 6, margin.t + 14);
  label('Luksus', 'end', width - margin.r - 6, margin.t + 14);
  label('Billig skuffelse', 'start', margin.l + 6, margin.t + plotH - 8);
  label('Kup', 'end', width - margin.r - 6, margin.t + plotH - 8);
  for (const ticker of tickers) {
    const anchor = svgNode(
      'a',
      { href: `/kort/#${ticker.slug}`, class: 'kurve-mark kurve-bolle-link' },
      svg,
    );
    svgNode(
      'circle',
      { class: 'bolle', cx: x(ticker.kurs), cy: y(ticker.pris), r: narrow ? 5 : 6 },
      anchor,
    );
    tooltip.bind(anchor, [
      ticker.navn,
      `Kurs ${number(ticker.kurs, 1)}`,
      `${number(ticker.pris)} kr.`,
    ]);
  }
};

const drawRace = (host, width, sectors, metric, tooltip) => {
  const rows = [...sectors].sort((a, b) => b[metric] - a[metric] || a.by.localeCompare(b.by, 'da')),
    max = Math.max(...rows.map(r => r[metric])),
    labelRoom = 64,
    barW = width - labelRoom - 4,
    height = rows.length * BAR_ROW + 4;
  const svg = svgNode('svg', { viewBox: `0 0 ${width} ${height}`, role: 'group' }, host);
  svg.setAttribute(
    'aria-label',
    `Søjler: ${metric === 'count' ? 'antal steder' : 'medianpris'} pr. område`,
  );
  rows.forEach((row, i) => {
    const top = i * BAR_ROW + 2,
      length = Math.max(6, (row[metric] / max) * barW),
      value = metric === 'count' ? number(row.count) : `${number(row.medianPris)} kr.`;
    const group = svgNode('g', { class: 'kurve-mark kurve-soejle' }, svg);
    svgNode('text', { class: 'kurve-akse kurve-navn', x: 2, y: top + 13 }, group, row.by);
    if (i === 0)
      svgNode(
        'rect',
        { class: 'kurve-skygge', x: 5, y: top + 21, width: length, height: 16, rx: 8 },
        group,
      );
    svgNode(
      'rect',
      {
        class: i === 0 ? 'kurve-bjaelke kurve-top' : 'kurve-bjaelke',
        x: 2,
        y: top + 18,
        width: length,
        height: 16,
        rx: 8,
      },
      group,
    );
    svgNode('text', { class: 'kurve-vaerdi', x: 2 + length + 8, y: top + 31 }, group, value);
    tooltip.bind(group, [
      row.by,
      `${number(row.count)} steder`,
      `Medianpris ${number(row.medianPris)} kr.`,
    ]);
  });
};

const drawRevisits = (host, width, panels, tooltip) => {
  if (!panels.length) {
    htmlNode('p', 'kurve-tom', 'Ingen steder er besøgt to gange med pris endnu.', host);
    return;
  }
  const prices = panels.flatMap(p => p.series.map(v => v.pris)),
    low = Math.min(...prices),
    high = Math.max(...prices),
    spread = high - low || 1,
    grid = htmlNode('div', 'kurve-panelnet', null, host);
  for (const ticker of panels) {
    const panel = htmlNode('div', 'kurve-panel', null, grid);
    htmlNode('h3', '', ticker.navn, panel);
    const w = 180,
      h = 110,
      svg = svgNode('svg', { viewBox: `0 0 ${w} ${h}`, role: 'group' }, panel),
      n = ticker.series.length,
      x = i => 22 + (i / (n - 1)) * (w - 44),
      y = v => 18 + (1 - (v - low) / spread) * 48;
    svg.setAttribute('aria-label', `${ticker.navn}: pris pr. besøg`);
    svgNode(
      'path',
      {
        class: 'kurve-linje kurve-bolle',
        d: ticker.series.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v.pris)}`).join(''),
      },
      svg,
    );
    ticker.series.forEach((visit, i) => {
      const dot = svgNode(
        'circle',
        { class: 'kurve-punkt kurve-mark kurve-bolle', cx: x(i), cy: y(visit.pris), r: 5 },
        svg,
      );
      svgNode(
        'text',
        {
          class: 'kurve-vaerdi kurve-lille',
          x: x(i),
          y: y(visit.pris) - 9,
          'text-anchor': 'middle',
        },
        svg,
        `${number(visit.pris)} kr.`,
      );
      svgNode(
        'text',
        { class: 'kurve-akse', x: x(i), y: 88, 'text-anchor': 'middle' },
        svg,
        `kurs ${number(visit.bmo, 1)}`,
      );
      svgNode(
        'text',
        { class: 'kurve-akse kurve-dato', x: x(i), y: 104, 'text-anchor': 'middle' },
        svg,
        visit.dato.slice(0, 7),
      );
      tooltip.bind(dot, [
        ticker.navn,
        visit.dato,
        `${number(visit.pris)} kr.`,
        `Kurs ${number(visit.bmo, 1)}`,
      ]);
    });
  }
};

export function renderCharts(section, market, cpi) {
  section.classList.add('kurver-sektion');
  const tooltip = makeTooltip(section),
    redraws = [];
  const figure = (title, caption) => {
    const fig = htmlNode('figure', 'kurve', null, section),
      cap = htmlNode('figcaption', '', null, fig);
    htmlNode('strong', '', title, cap);
    htmlNode('span', '', caption, cap);
    const host = htmlNode('div', 'kurve-flade', null, fig);
    return { fig, host };
  };
  const register = (host, draw) => {
    makeRoving(host);
    const run = () => {
      host.replaceChildren();
      tooltip.hide();
      try {
        draw(host, Math.max(280, Math.floor(host.clientWidth || section.clientWidth || 320)));
      } catch {
        host.replaceChildren();
      }
      const marks = markList(host);
      if (marks.length) setTabStop(marks, marks[0]);
    };
    redraws.push(run);
    run();
  };

  const rows = inflationRows(market, cpi),
    hasBread = rows.some(row => row.brod != null);
  const first = figure(
    'Bolleinflation',
    hasBread
      ? 'Bollens pris mod brødpriserne i Danmark. Begge er sat til 100 i første halvår. Kilde: Bolle med Ost og Danmarks Statistik (PRIS01), serien Brød og bagværk.'
      : 'Bollens pris, sat til 100 i første halvår. Sammenligningen med brødpriserne i Danmark mangler. Kilde: Bolle med Ost.',
  );
  const legend = htmlNode('ul', 'kurve-forklaring', null, first.fig);
  first.fig.insertBefore(legend, first.host);
  for (const [className, name] of [
    ['kurve-bolle', 'Bollen'],
    ...(hasBread ? [['kurve-brod', 'Brød i Danmark']] : []),
  ]) {
    const item = htmlNode('li', '', null, legend),
      key = svgNode(
        'svg',
        { viewBox: '0 0 28 10', width: 28, height: 10, 'aria-hidden': 'true' },
        item,
      );
    svgNode('path', { class: `kurve-linje ${className}`, d: 'M2 5H26' }, key);
    htmlNode('span', '', name, item);
  }
  tableOf(
    first.fig,
    hasBread
      ? ['Halvår', 'Bollen (indeks)', 'Brød i Danmark (indeks)']
      : ['Halvår', 'Bollen (indeks)'],
    rows.map(r => [
      r.period,
      number(r.bolle, 1),
      ...(hasBread ? [r.brod == null ? 'mangler' : number(r.brod, 1)] : []),
    ]),
  );
  register(first.host, (host, width) => drawInflation(host, width, rows, tooltip, hasBread));

  const tickers = market.tickers,
    second = figure(
      'Værdikortet',
      'Hvert sted som en bolle: kurs mod pris. De stiplede linjer er medianerne. Tryk på en bolle for at se stedet på kortet. Kilde: Bolle med Ost.',
    );
  tableOf(
    second.fig,
    ['Sted', 'Kurs', 'Pris (kr.)'],
    tickers.map(t => [t.navn, number(t.kurs, 1), number(t.pris)]),
  );
  const medianKurs = median(tickers.map(t => t.kurs)),
    medianPris = median(tickers.map(t => t.pris));
  register(second.host, (host, width) =>
    drawScatter(host, width, tickers, medianKurs, medianPris, tooltip),
  );

  const third = figure(
    'Bydelskapløbet',
    'Hvilke områder har flest steder, og hvor er bollen dyrest. Kilde: Bolle med Ost.',
  );
  const toggle = htmlNode('div', 'kurve-valg', null, third.fig);
  third.fig.insertBefore(toggle, third.host);
  let metric = 'count';
  const buttons = TOGGLES.map(([key, text]) => {
    const button = htmlNode('button', 'kurve-knap', text, toggle);
    button.type = 'button';
    button.addEventListener('click', () => {
      metric = key;
      sync();
      raceRun();
    });
    return [key, button];
  });
  const sync = () =>
    buttons.forEach(([key, b]) => b.setAttribute('aria-pressed', String(key === metric)));
  sync();
  tableOf(
    third.fig,
    ['Område', 'Antal steder', 'Medianpris (kr.)'],
    market.sectors.map(s => [s.by, number(s.count), number(s.medianPris)]),
  );
  register(third.host, (host, width) => drawRace(host, width, market.sectors, metric, tooltip));
  const raceRun = redraws.at(-1);

  const panels = tickers
      .filter(t => t.series.length >= 2)
      .sort((a, b) => b.series.length - a.series.length || a.navn.localeCompare(b.navn, 'da'))
      .slice(0, PANEL_LIMIT),
    fourth = figure(
      'Genbesøg',
      'Prisen ved hvert besøg på steder, der er besøgt mere end én gang. Under prikken står kursen. Kilde: Bolle med Ost.',
    );
  tableOf(
    fourth.fig,
    ['Sted', 'Dato', 'Pris (kr.)', 'Kurs'],
    panels.length
      ? panels.flatMap(t => t.series.map(v => [t.navn, v.dato, number(v.pris), number(v.bmo, 1)]))
      : [['Ingen endnu', '', '', '']],
  );
  register(fourth.host, (host, width) => drawRevisits(host, width, panels, tooltip));

  let timer = 0,
    lastWidth = section.clientWidth;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (section.clientWidth === lastWidth) return;
      lastWidth = section.clientWidth;
      redraws.forEach(run => run());
    }, 150);
  });
}
