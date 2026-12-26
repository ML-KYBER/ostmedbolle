import { byId, make, makeSvg } from '../assets/js/core/elements.js';
import { fill } from './dom.js';
import { kr, kroner } from './format.js';
import { priceVerdict } from './visits.js';

const input = byId('pris');
const output = byId('din-pris');
const box = byId('tjek-graf');
const verdictLine = byId('tjek-dom');

const binned = (prices, low, high) => {
  const bins = [];
  for (let from = low; from < high; from += 5)
    bins.push(
      prices
        .filter(p => (p >= from && p < from + 5) || (from + 5 >= high && p >= high))
        .sort((a, b) => a - b),
    );
  return bins;
};

// Which dot is yours, and which cost more.
const against = (paid, price) => {
  if (Math.abs(paid - price) < 1e-9) return ' lige';
  return paid > price ? ' over' : '';
};

const drawDots = (prices, price) => {
  const width = Math.max(280, box.clientWidth);
  const low = +input.min;
  const high = +input.max;
  const bins = binned(prices, low, high);
  const binWidth = width / bins.length;
  const r = Math.min(4.5, ((binWidth - 2) / 2 - 1.6) / 2);
  const step = 2 * r + 1.6;
  const perRow = Math.max(1, Math.floor((binWidth - 2) / step + 1e-9));
  const rows = Math.max(...bins.map(b => Math.ceil(b.length / perRow)));
  const height = rows * step + 30;
  const base = height - 24;
  const x = p => ((p - low) / (high - low)) * width;
  const svg = makeSvg('svg', {
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': 'Alle priser i dagens priser som prikker, én pr. bolle',
  });
  svg.append(makeSvg('line', { x1: 0, x2: width, y1: base + 2, y2: base + 2, class: 'gitter' }));
  for (const tick of [20, 30, 40, 50, 60, 70, 80, 90])
    if (tick > low && tick < high)
      svg.append(
        makeSvg(
          'text',
          { x: x(tick), y: height - 6, 'text-anchor': 'middle', class: 'akse' },
          `${tick}\u00a0kr.`,
        ),
      );
  bins.forEach((bin, i) => {
    const x0 = i * binWidth + (binWidth - perRow * step) / 2 + r + 0.8;
    bin.forEach((p, j) =>
      svg.append(
        makeSvg('circle', {
          cx: x0 + (j % perRow) * step,
          cy: base - Math.floor(j / perRow) * step - r,
          r,
          class: `prik besog${against(p, price)}`,
        }),
      ),
    );
  });
  svg.append(
    makeSvg('line', { x1: x(price), x2: x(price), y1: 4, y2: base + 6, class: 'din-linje' }),
  );
  box.replaceChildren(svg);
};

const describeVerdict = result => {
  const { n, price, equal, position } = result;
  const note = make(
    'small',
    'usikker-note',
    `± ${result.margin} procentpoint, med 95\u00a0% sikkerhed.`,
  );
  if (position === 'billigst')
    return fill(
      verdictLine,
      'Billigere end ',
      ['b', `alle ${n}`],
      ' boller, Bolle med Ost har betalt for, regnet i dagens priser. Hvor har du fundet den?',
    );
  if (position === 'dyrest')
    return fill(
      verdictLine,
      'Dyrere end ',
      ['b', `alle ${n}`],
      ' boller, Bolle med Ost har betalt for, regnet i dagens priser. Den må have været god.',
    );
  fill(
    verdictLine,
    `Af ${n} boller var `,
    ['b', `${result.cheaperPct}\u00a0%`],
    ' billigere og ',
    ['b', `${result.dearerPct}\u00a0%`],
    ` dyrere end din, regnet i dagens priser${equal ? `, og ${equal} kostede præcis ${kroner(price)} kr` : ''}. ${result.verdictText} `,
    note,
  );
};

export const setupCheck = visits => {
  const chosen = Math.round(new URLSearchParams(location.search).get('pris'));
  if (chosen >= +input.min && chosen <= +input.max) input.value = String(chosen);
  const draw = () => {
    const price = +input.value;
    const result = priceVerdict(price, visits);
    output.textContent = kr(price);
    drawDots(result.prices, price);
    describeVerdict(result);
  };
  input.addEventListener('input', draw);
  for (const [id, change] of [
    ['minus', -1],
    ['plus', 1],
  ])
    byId(id).addEventListener('click', () => {
      input.value = String(+input.value + change);
      draw();
    });
  return draw;
};
