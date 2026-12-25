import { addDistrictRace } from './charts/districts.js';
import { createFigures } from './charts/figures.js';
import { addInflationChart } from './charts/inflation.js';
import { addRevisits } from './charts/revisits.js';
import { createTooltip } from './charts/tooltip.js';
import { addValueMap } from './charts/value-map.js';

export function renderCharts(section, market, cpi) {
  section.classList.add('kurver-sektion');
  const figures = createFigures(section, createTooltip(section));
  addInflationChart(figures, market, cpi);
  addValueMap(figures, market.tickers);
  addDistrictRace(figures, market.sectors);
  addRevisits(figures, market.tickers);
  figures.redrawOnResize();
}
