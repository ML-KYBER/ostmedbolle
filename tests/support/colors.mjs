/** WCAG's luminance and contrast, for colours written as #rrggbb, rgb() or rgba(). */
const createColors = () => {
  const channel = value => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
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
  const over = (top, bottom, opacity = 1) => {
    const [r, g, b, own] = parse(top);
    const [r2, g2, b2] = parse(bottom);
    const a = own * opacity;
    return `rgb(${r * a + r2 * (1 - a)},${g * a + g2 * (1 - a)},${b * a + b2 * (1 - a)})`;
  };

  const brightness = (r, g, b) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  const luminance = text => brightness(...parse(text));
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const contrast = (a, b) => ratio(luminance(a), luminance(b));

  return { over, brightness, luminance, ratio, contrast };
};

export const { over, brightness, luminance, ratio, contrast } = createColors();

/** Gives the pages of a browser context the same functions, as `window.colors`. */
export const installColors = context =>
  context.addInitScript(`window.colors = (${createColors})()`);
