import { createSvg } from '../dom.js';
import { formatNumber } from '../format.js';
import { median } from '../market.js';
import { drawGrid } from './axes.js';
import { niceTicks } from './data.js';
import { addTable } from './table.js';

const layout = (width, tickers) => {
  const margin = { l: 44, r: 12, t: 12, b: 40 };
  const height = Math.max(300, Math.min(520, width * 0.8));
  const plotWidth = width - margin.l - margin.r;
  const plotHeight = height - margin.t - margin.b;
  const scores = tickers.map(ticker => ticker.kurs);
  const xLow = Math.floor(Math.min(...scores) * 2) / 2 - 0.25;
  const xHigh = Math.ceil(Math.max(...scores) * 2) / 2 + 0.25;
  const yHigh = Math.ceil((Math.max(...tickers.map(ticker => ticker.pris)) * 1.08) / 10) * 10;
  const yTicks = niceTicks(0, yHigh, 5).filter(tick => tick <= yHigh);
  const toX = score => margin.l + ((score - xLow) / (xHigh - xLow)) * plotWidth;
  const toY = price => margin.t + (1 - price / yHigh) * plotHeight;
  return { width, height, margin, plotWidth, plotHeight, xLow, xHigh, yTicks, toX, toY };
};

const drawAxes = (svg, { width, height, margin, plotWidth, xLow, xHigh, yTicks, toX, toY }) => {
  drawGrid(svg, yTicks, toY, margin.l, width - margin.r);
  for (let score = Math.ceil(xLow); score <= xHigh; score++)
    createSvg(
      'text',
      { class: 'kurve-akse', x: toX(score), y: height - 22, 'text-anchor': 'middle' },
      svg,
      formatNumber(score),
    );
  createSvg(
    'text',
    { class: 'kurve-akse', x: margin.l + plotWidth / 2, y: height - 4, 'text-anchor': 'middle' },
    svg,
    'Kurs (BMO-point)',
  );
  createSvg(
    'text',
    { class: 'kurve-akse', x: margin.l - 6, y: 8, 'text-anchor': 'end' },
    svg,
    'kr.',
  );
};

const drawQuadrants = (svg, { width, margin, plotHeight, toX, toY }, middle) => {
  const x = toX(middle.score);
  const y = toY(middle.price);
  createSvg(
    'line',
    { class: 'kurve-median', x1: x, x2: x, y1: margin.t, y2: margin.t + plotHeight },
    svg,
  );
  createSvg(
    'line',
    { class: 'kurve-median', x1: margin.l, x2: width - margin.r, y1: y, y2: y },
    svg,
  );
  const left = margin.l + 6;
  const right = width - margin.r - 6;
  const top = margin.t + 14;
  const bottom = margin.t + plotHeight - 8;
  for (const [text, anchor, atX, atY] of [
    ['Dyr skuffelse', 'start', left, top],
    ['Luksus', 'end', right, top],
    ['Billig skuffelse', 'start', left, bottom],
    ['Kup', 'end', right, bottom],
  ])
    createSvg(
      'text',
      { class: 'kurve-kvadrant', x: atX, y: atY, 'text-anchor': anchor },
      svg,
      text,
    );
};

const drawBuns = (svg, tickers, { width, toX, toY }, tooltip) => {
  const radius = width < 480 ? 5 : 6;
  for (const ticker of tickers) {
    const link = createSvg(
      'a',
      { href: `/kort/#${ticker.slug}`, class: 'kurve-mark kurve-bolle-link' },
      svg,
    );
    createSvg(
      'circle',
      { class: 'bolle', cx: toX(ticker.kurs), cy: toY(ticker.pris), r: radius },
      link,
    );
    tooltip.bind(link, [
      ticker.navn,
      `Kurs ${formatNumber(ticker.kurs, 1)}`,
      `${formatNumber(ticker.pris)} kr.`,
    ]);
  }
};

const draw = (host, width, tickers, middle, tooltip) => {
  const chart = layout(width, tickers);
  const svg = createSvg('svg', { viewBox: `0 0 ${width} ${chart.height}`, role: 'group' }, host);
  svg.setAttribute('aria-label', 'Punktdiagram: kurs mod pris for hvert sted');
  drawAxes(svg, chart);
  drawQuadrants(svg, chart, middle);
  drawBuns(svg, tickers, chart, tooltip);
};

export const addValueMap = ({ figure, register, tooltip }, tickers) => {
  const { fig, host } = figure(
    'Værdikortet',
    'Hvert sted som en bolle: kurs mod pris. De stiplede linjer er medianerne. Tryk på en bolle for at se stedet på kortet. Kilde: Bolle med Ost.',
  );
  addTable(
    fig,
    ['Sted', 'Kurs', 'Pris (kr.)'],
    tickers.map(ticker => [ticker.navn, formatNumber(ticker.kurs, 1), formatNumber(ticker.pris)]),
  );
  const middle = {
    score: median(tickers.map(ticker => ticker.kurs)),
    price: median(tickers.map(ticker => ticker.pris)),
  };
  register(host, (surface, width) => draw(surface, width, tickers, middle, tooltip));
};
