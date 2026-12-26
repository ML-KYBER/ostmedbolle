export default kit => {
  const { INK, soft, line } = kit;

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
    marks,
    shadow,
    snow,
  };
};
