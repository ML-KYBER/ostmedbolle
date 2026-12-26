import { addSvg } from '../../assets/js/core/elements.js';
import { addElement } from '../dom.js';
import { formatNumber } from '../format.js';
import { addTable } from './table.js';

const PANEL_LIMIT = 16;
const PANEL_WIDTH = 180;
const PANEL_HEIGHT = 110;

const drawVisit = (svg, ticker, visit, x, y, tooltip) => {
  const dot = addSvg(svg, 'circle', {
    class: 'kurve-punkt kurve-mark kurve-bolle',
    cx: x,
    cy: y,
    r: 5,
  });
  addSvg(
    svg,
    'text',
    { class: 'kurve-vaerdi kurve-lille', x, y: y - 9, 'text-anchor': 'middle' },
    `${formatNumber(visit.pris)} kr.`,
  );
  addSvg(
    svg,
    'text',
    { class: 'kurve-akse', x, y: 88, 'text-anchor': 'middle' },
    `kurs ${formatNumber(visit.bmo, 1)}`,
  );
  addSvg(
    svg,
    'text',
    { class: 'kurve-akse kurve-dato', x, y: 104, 'text-anchor': 'middle' },
    visit.dato.slice(0, 7),
  );
  tooltip.bind(dot, [
    ticker.navn,
    visit.dato,
    `${formatNumber(visit.pris)} kr.`,
    `Kurs ${formatNumber(visit.bmo, 1)}`,
  ]);
};

// Every panel shares one price scale, so two places can be compared.
const drawPanel = (grid, ticker, { low, spread }, tooltip) => {
  const panel = addElement(grid, 'div', 'kurve-panel');
  addElement(panel, 'h3', null, ticker.navn);
  const svg = addSvg(panel, 'svg', {
    viewBox: `0 0 ${PANEL_WIDTH} ${PANEL_HEIGHT}`,
    role: 'group',
  });
  const visits = ticker.series.length;
  const toX = index => 22 + (index / (visits - 1)) * (PANEL_WIDTH - 44);
  const toY = price => 18 + (1 - (price - low) / spread) * 48;
  svg.setAttribute('aria-label', `${ticker.navn}: pris pr. besøg`);
  const path = ticker.series
    .map((visit, index) => `${index ? 'L' : 'M'}${toX(index)} ${toY(visit.pris)}`)
    .join('');
  addSvg(svg, 'path', { class: 'kurve-linje kurve-bolle', d: path });
  ticker.series.forEach((visit, index) =>
    drawVisit(svg, ticker, visit, toX(index), toY(visit.pris), tooltip),
  );
};

const draw = (host, panels, tooltip) => {
  if (!panels.length) {
    addElement(host, 'p', 'kurve-tom', 'Ingen steder er besøgt to gange med pris endnu.');
    return;
  }
  const prices = panels.flatMap(ticker => ticker.series.map(visit => visit.pris));
  const low = Math.min(...prices);
  const scale = { low, spread: Math.max(...prices) - low || 1 };
  const grid = addElement(host, 'div', 'kurve-panelnet');
  for (const ticker of panels) drawPanel(grid, ticker, scale, tooltip);
};

export const addRevisits = ({ figure, register, tooltip }, tickers) => {
  const panels = tickers
    .filter(ticker => ticker.series.length >= 2)
    .sort((a, b) => b.series.length - a.series.length || a.navn.localeCompare(b.navn, 'da'))
    .slice(0, PANEL_LIMIT);
  const { fig, host } = figure(
    'Genbesøg',
    'Prisen ved hvert besøg på steder, der er besøgt mere end én gang. Under prikken står kursen. Kilde: Bolle med Ost.',
  );
  addTable(
    fig,
    ['Sted', 'Dato', 'Pris (kr.)', 'Kurs'],
    panels.length
      ? panels.flatMap(ticker =>
          ticker.series.map(visit => [
            ticker.navn,
            visit.dato,
            formatNumber(visit.pris),
            formatNumber(visit.bmo, 1),
          ]),
        )
      : [['Ingen endnu', '', '', '']],
  );
  register(host, surface => draw(surface, panels, tooltip));
};
