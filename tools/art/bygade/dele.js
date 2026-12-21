'use strict';

module.exports = kit => {
  const { INK, num, soft, line } = kit;

  const rect = (x1, y1, x2, y2) => `M${num(x1)},${num(y1)}H${num(x2)}V${num(y2)}H${num(x1)}Z`;

  const arch = (x, y, w, h) => {
    const r = w / 2;
    return `M${num(x)},${num(y + h)}V${num(y + r)}A${num(r)},${num(r)} 0 0 1 ${num(x + w)},${num(y + r)}V${num(y + h)}Z`;
  };

  const tint = (d, tone, opacity) => soft(d, tone, { opacity: String(opacity) });

  const marks = (d, tone, opacity, width = 2.2) =>
    line(d, width, tone, { opacity: String(opacity) });

  const shadow = (d, dx = 5, dy = 5) => `<g transform="translate(${dx} ${dy})">${soft(d, INK)}</g>`;

  const snow = d =>
    `<path d="${d}" fill="var(--sne, transparent)" stroke="var(--sne-kant, transparent)" stroke-width="2.6" stroke-linejoin="round"/>`;

  return {
    LEAF: '#7FBB8A',
    LEAF_DEEP: '#4E9A63',
    LEAF_MID: '#5FAE6E',
    LEAF_LIGHT: '#9AD7A2',
    SKY: '#7CC8F2',
    PINK: '#FF9AC8',
    TILE: '#D2693F',
    FELT: '#2E7D5B',
    FELT_DARK: '#1F5A41',
    COPPER: '#7CC2A6',
    STONE: '#E8DDC9',
    STONE_DARK: '#D9CDB8',
    SHADE: '#5A4A42',
    rect,
    arch,
    tint,
    marks,
    shadow,
    snow,
  };
};
