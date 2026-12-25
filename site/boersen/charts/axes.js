import { createSvg } from '../dom.js';
import { formatNumber } from '../format.js';

export const drawGrid = (svg, ticks, toY, left, right) => {
  for (const tick of ticks) {
    createSvg(
      'line',
      { class: 'kurve-gitter', x1: left, x2: right, y1: toY(tick), y2: toY(tick) },
      svg,
    );
    createSvg(
      'text',
      { class: 'kurve-akse', x: left - 6, y: toY(tick) + 4, 'text-anchor': 'end' },
      svg,
      formatNumber(tick),
    );
  }
};
