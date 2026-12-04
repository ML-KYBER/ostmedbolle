export const PIXEL_RATIO = 2;

function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width * PIXEL_RATIO;
  canvas.height = height * PIXEL_RATIO;
  const ctx = canvas.getContext('2d');
  ctx.scale(PIXEL_RATIO, PIXEL_RATIO);
  return [canvas, ctx];
}

function seededRandom(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function drawWrapped(size, draw) {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) draw(dx, dy);
}

function paperPatches(ctx, random, size, night, ink) {
  for (let i = 0; i < 7; i++) {
    const x = random() * size;
    const y = random() * size;
    const radius = 30 + random() * 50;
    const alpha = (night ? 0.012 : 0.022) * (0.5 + random());
    drawWrapped(size, (dx, dy) => {
      const gradient = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, radius);
      gradient.addColorStop(0, `rgba(${ink},${alpha})`);
      gradient.addColorStop(1, `rgba(${ink},0)`);
      ctx.fillStyle = gradient;
      ctx.fillRect(x + dx - radius, y + dy - radius, radius * 2, radius * 2);
    });
  }
}

function paperSpeckles(ctx, random, size, night, ink) {
  for (let i = 0; i < 2600; i++) {
    const x = random() * size;
    const y = random() * size;
    const w = 0.4 + random() * 0.8;
    const alpha = (night ? 0.025 : 0.04) + random() * (night ? 0.035 : 0.06);
    ctx.fillStyle = `rgba(${ink},${alpha})`;
    drawWrapped(size, (dx, dy) => ctx.fillRect(x + dx, y + dy, w, w));
  }
}

function paperFibres(ctx, random, size, night, ink) {
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.45;
  for (let i = 0; i < 40; i++) {
    const x = random() * size;
    const y = random() * size;
    const angle = random() * Math.PI;
    const length = 4 + random() * 9;
    const bend = (random() - 0.5) * 4;
    const alpha = (night ? 0.04 : 0.07) * (0.6 + random() * 0.8);
    const endX = Math.cos(angle) * length;
    const endY = Math.sin(angle) * length;
    ctx.strokeStyle = `rgba(${ink},${alpha})`;
    drawWrapped(size, (dx, dy) => {
      ctx.beginPath();
      ctx.moveTo(x + dx, y + dy);
      ctx.quadraticCurveTo(
        x + dx + endX / 2 - (endY * bend) / length,
        y + dy + endY / 2 + (endX * bend) / length,
        x + dx + endX,
        y + dy + endY,
      );
      ctx.stroke();
    });
  }
}

function drawPaperTexture(night) {
  const size = 256;
  const [canvas, ctx] = createCanvas(size, size);
  const random = seededRandom(7);
  const ink = night ? '237,239,250' : '107,90,76';
  paperPatches(ctx, random, size, night, ink);
  paperSpeckles(ctx, random, size, night, ink);
  paperFibres(ctx, random, size, night, ink);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function drawHatchTexture(night) {
  const size = 48;
  const [canvas, ctx] = createCanvas(size, size);
  const random = seededRandom(11);
  const ink = night ? '157,186,136' : '104,136,64';
  ctx.lineCap = 'round';
  for (let offset = 0; offset < size; offset += 6) {
    let start = random() * 4;
    while (start < size) {
      const length = 7 + random() * 16;
      const end = Math.min(size, start + length);
      const alpha = (night ? 0.13 : 0.26) + random() * (night ? 0.1 : 0.14);
      ctx.strokeStyle = `rgba(${ink},${alpha})`;
      ctx.lineWidth = 0.7 + random() * 0.35;
      drawWrapped(size, (dx, dy) => {
        ctx.beginPath();
        ctx.moveTo(start + dx, start + offset + dy);
        ctx.lineTo(end + dx, end + offset + dy);
        ctx.stroke();
      });
      start = end + 1.5 + random() * 3;
    }
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export function createTexture(id) {
  const night = id.endsWith('nat');
  return id.startsWith('mpapir') ? drawPaperTexture(night) : drawHatchTexture(night);
}

export { createCanvas };
