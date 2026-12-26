import { addSvg } from '../../assets/js/core/elements.js';
import { addElement } from '../dom.js';
import { formatNumber } from '../format.js';
import { addTable } from './table.js';

const BAR_ROW = 46;
const LABEL_ROOM = 64;
const TOGGLES = [
  ['count', 'Antal steder'],
  ['medianPris', 'Medianpris'],
];

const drawRow = (svg, row, { top, length, value, first }, tooltip) => {
  const group = addSvg(svg, 'g', { class: 'kurve-mark kurve-soejle' });
  addSvg(group, 'text', { class: 'kurve-akse kurve-navn', x: 2, y: top + 13 }, row.by);
  if (first)
    addSvg(group, 'rect', {
      class: 'kurve-skygge',
      x: 5,
      y: top + 21,
      width: length,
      height: 16,
      rx: 8,
    });
  addSvg(group, 'rect', {
    class: first ? 'kurve-bjaelke kurve-top' : 'kurve-bjaelke',
    x: 2,
    y: top + 18,
    width: length,
    height: 16,
    rx: 8,
  });
  addSvg(group, 'text', { class: 'kurve-vaerdi', x: 2 + length + 8, y: top + 31 }, value);
  tooltip.bind(group, [
    row.by,
    `${formatNumber(row.count)} steder`,
    `Medianpris ${formatNumber(row.medianPris)} kr.`,
  ]);
};

const draw = (host, width, sectors, metric, tooltip) => {
  const rows = [...sectors].sort((a, b) => b[metric] - a[metric] || a.by.localeCompare(b.by, 'da'));
  const most = Math.max(...rows.map(row => row[metric]));
  const barWidth = width - LABEL_ROOM - 4;
  const height = rows.length * BAR_ROW + 4;
  const svg = addSvg(host, 'svg', { viewBox: `0 0 ${width} ${height}`, role: 'group' });
  svg.setAttribute(
    'aria-label',
    `Søjler: ${metric === 'count' ? 'antal steder' : 'medianpris'} pr. område`,
  );
  rows.forEach((row, index) => {
    const bar = {
      top: index * BAR_ROW + 2,
      length: Math.max(6, (row[metric] / most) * barWidth),
      value: metric === 'count' ? formatNumber(row.count) : `${formatNumber(row.medianPris)} kr.`,
      first: index === 0,
    };
    drawRow(svg, row, bar, tooltip);
  });
};

export const addDistrictRace = ({ figure, register, tooltip }, sectors) => {
  const { fig, host } = figure(
    'Bydelskapløbet',
    'Hvilke områder har flest steder, og hvor er bollen dyrest. Kilde: Bolle med Ost.',
  );
  const toggle = addElement(fig, 'div', 'kurve-valg');
  fig.insertBefore(toggle, host);
  let metric = 'count';
  let redraw = null;
  const buttons = TOGGLES.map(([key, text]) => {
    const button = addElement(toggle, 'button', 'kurve-knap', text);
    button.type = 'button';
    button.addEventListener('click', () => {
      metric = key;
      showChoice();
      redraw();
    });
    return [key, button];
  });
  const showChoice = () =>
    buttons.forEach(([key, button]) => button.setAttribute('aria-pressed', String(key === metric)));
  showChoice();
  addTable(
    fig,
    ['Område', 'Antal steder', 'Medianpris (kr.)'],
    sectors.map(sector => [sector.by, formatNumber(sector.count), formatNumber(sector.medianPris)]),
  );
  redraw = register(host, (surface, width) => draw(surface, width, sectors, metric, tooltip));
};
