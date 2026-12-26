import { addSvg } from '../../assets/js/core/elements.js';
import { formatNumber } from '../format.js';

export const drawGrid = (svg, ticks, toY, left, right) => {
  for (const tick of ticks) {
    addSvg(svg, 'line', {
      class: 'kurve-gitter',
      x1: left,
      x2: right,
      y1: toY(tick),
      y2: toY(tick),
    });
    addSvg(
      svg,
      'text',
      { class: 'kurve-akse', x: left - 6, y: toY(tick) + 4, 'text-anchor': 'end' },
      formatNumber(tick),
    );
  }
};
