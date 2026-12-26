const linear = value => {
  const v = value / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const luminance = (r, g, b) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

const pixelsBehind = async (page, clip) => {
  const png = await page.screenshot({ clip });
  return page.evaluate(async b64 => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const pixels = [];
    for (let i = 0; i < data.length; i += 4) pixels.push([data[i], data[i + 1], data[i + 2]]);
    return pixels;
  }, png.toString('base64'));
};

export const contrast = async (page, selector) => {
  const found = await page.evaluate(sel => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    const color = getComputedStyle(el)
      .color.match(/[\d.]+/g)
      .map(Number);
    return { x: r.x, y: r.y, w: r.width, h: r.height, color };
  }, selector);
  if (!found || found.w < 2 || found.h < 2) return null;
  await page.evaluate(() =>
    document.querySelectorAll('.hero > *').forEach(n => (n.style.visibility = 'hidden')),
  );
  const clip = {
    x: Math.max(0, Math.floor(found.x)),
    y: Math.max(0, Math.floor(found.y)),
    width: Math.max(2, Math.min(Math.ceil(found.w), (await page.viewportSize()).width - found.x)),
    height: Math.max(2, Math.ceil(found.h)),
  };
  const pixels = await pixelsBehind(page, clip);
  await page.evaluate(() =>
    document.querySelectorAll('.hero > *').forEach(n => (n.style.visibility = '')),
  );
  const text = luminance(...found.color);
  const behind = pixels.map(pixel => luminance(...pixel)).sort((a, b) => a - b);
  const bg = behind[Math.floor(behind.length * (text < 0.4 ? 0.1 : 0.9))];
  const [hi, lo] = text > bg ? [text, bg] : [bg, text];
  return (hi + 0.05) / (lo + 0.05);
};
