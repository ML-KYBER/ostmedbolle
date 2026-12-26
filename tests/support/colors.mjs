// WCAG relative luminance and contrast for colours written as #rrggbb or rgb()/rgba().
const channel = value => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const parse = text => {
  if (text.startsWith('#')) {
    const n = parseInt(text.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const [r, g, b, a = 1] = text.match(/[\d.]+/g).map(Number);
  return [r, g, b, a];
};

/** The colour seen when a see-through `top` lies on `bottom`. */
export const over = (top, bottom) => {
  const [r, g, b, a] = parse(top);
  const [r2, g2, b2] = parse(bottom);
  return `rgb(${r * a + r2 * (1 - a)},${g * a + g2 * (1 - a)},${b * a + b2 * (1 - a)})`;
};

export const luminance = text => {
  const [r, g, b] = parse(text);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

export const contrast = (a, b) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};
