import { INK, at, bake, chance, dot, paint } from '../draw.js';
import { sign, waves } from '../things.js';
import { BRIDGE, HILLS, LIP, SEA, TOASTER, heightAt, slopeAt } from './hills.js';

const STEP = 14;
const DAY = {
  butter: '#ffe27f',
  light: '#fff0a8',
  shade: '#f0c84a',
  rye: '#8a5a3a',
  ryeDark: '#6f4630',
  seed: '#c98f5e',
  sea: ['#4aa4dc', '#2f86c4', '#a8def8'],
  milk: '#fffdf6',
};
const NIGHT = {
  butter: '#e9c668',
  light: '#f8dc8b',
  shade: '#c99f45',
  rye: '#5a3a36',
  ryeDark: '#472d30',
  seed: '#8d6250',
  sea: ['#2a3c78', '#1d2a5b', '#74f2df'],
  milk: '#dfe4f4',
};
const DRIP = `M${LIP - 3} ${heightAt(LIP) + 1}H${LIP}C${LIP + 14} ${heightAt(LIP)} ${LIP + 18} ${heightAt(LIP) + 16} ${LIP + 17} ${heightAt(LIP) + 40}V${heightAt(LIP) + 128}Q${LIP + 8} ${heightAt(LIP) + 148} ${LIP - 1} ${heightAt(LIP) + 128}V${heightAt(LIP) + 90}`;
const DROPS = HILLS.slice(1, -1).filter((hill, index) => HILLS[index + 2][1] > hill[1] + 60);

const SIGNS = [390, 6620, 10420];

const crumbTile = colors =>
  bake(360, 360, 1, ctx => {
    ctx.fillStyle = colors.rye;
    ctx.fillRect(0, 0, 360, 360);
    for (let i = 0; i < 46; i++) {
      const x = 14 + chance(i) * 332;
      const y = 14 + chance(i + 60) * 332;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(chance(i + 7) * 3);
      if (i % 3) dot(ctx, 0, 0, 7, 3.4, colors.seed);
      else dot(ctx, 0, 0, 9, 6, colors.ryeDark);
      ctx.restore();
    }
  });

const plant = (ctx, x, index, time) => {
  const y = heightAt(x) + 3;
  const kind = chance(index * 3.3);
  const lean = Math.atan(slopeAt(x)) * 0.5;
  const sway = Math.sin(time * 1.6 + index) * 3;
  at(ctx, x, y, { turn: lean, sx: 0.8 + chance(index) * 0.4 }, () => {
    if (kind < 0.56) {
      const stems = `M-9 4Q-13-20 ${-20 + sway}-34M0 4Q0-26 ${3 + sway}-48M8 4Q12-18 ${20 + sway}-28`;
      paint(ctx, stems, null, 7.5);
      paint(ctx, stems, null, 3, '#5fa873');
    } else if (kind < 0.76) {
      paint(ctx, 'M0-28Q-12-44-22-42M0-28Q2-46 10-52', null, 7);
      paint(ctx, 'M0-28Q-12-44-22-42M0-28Q2-46 10-52', null, 2.6, '#8fcf9a');
      dot(ctx, 0, -13, 17, 16, '#d14e32', 3);
      paint(ctx, 'M-14-4Q0 8 14-4L8 4H-8Z', '#fff9ee', 0);
      paint(ctx, 'M-9-19Q-5-24 1-24', null, 3, '#f0a9a0');
    } else {
      paint(ctx, 'M-26 6V-46Q-34-70-12-70H14Q34-70 26-46V6Z', '#b9692b', 3);
      paint(ctx, 'M-19 6V-44Q-24-62-9-62H11Q25-62 19-44V6Z', '#f3d79e', 0);
      dot(ctx, -6, -40, 3, 2, '#d9a066');
      dot(ctx, 8, -26, 3, 2, '#d9a066');
      dot(ctx, -4, -14, 2.4, 2, '#d9a066');
    }
  });
};

const plants = (ctx, from, to, time) => {
  const [bridgeFrom, bridgeTo] = BRIDGE;
  for (let i = Math.floor(from / 170); i < to / 170; i++) {
    const x = i * 170 + chance(i) * 110;
    const onBridge = x >= bridgeFrom - 170 && x <= bridgeTo + 140;
    if (chance(i + 0.5) < 0.62 && !onBridge && x < LIP - 60) plant(ctx, x, i, time);
  }
};

const knife = (ctx, time) => {
  const [from, to] = BRIDGE;
  const y = heightAt(from) + 1;
  paint(
    ctx,
    `M${from - 110} ${y}H${to - 260}V${y + 40}H${from + 60}Q${from - 70} ${y + 40} ${from - 110} ${y}Z`,
    '#c3cad8',
    3.2,
  );
  paint(ctx, `M${from - 20} ${y + 30}H${to - 270}`, null, 7, '#97a1b6');
  const glint = from + ((time * 260) % 900);
  if (glint < to - 300) paint(ctx, `M${glint} ${y + 7}L${glint + 26} ${y + 7}`, null, 5, '#fff');
  paint(ctx, `M${to - 262} ${y - 4}h22v50h-22Z`, '#a9b2c4', 3);
  paint(ctx, `M${to - 240} ${y}H${to + 70}q26 4 26 22t-26 22H${to - 240}Z`, '#d14e32', 3.2);
  for (const x of [to - 190, to - 80, to + 40]) dot(ctx, x, y + 21, 6, 6, '#ffb43f', 2.4);
};

const toaster = (ctx, pop, time) => {
  const x = TOASTER + 130;
  at(ctx, x, heightAt(x) + 6, { turn: Math.atan(slopeAt(x)) }, () => {
    const up = pop < 0 ? 0 : Math.max(0, 230 * pop - 170 * pop * pop);
    at(ctx, -4, -78 - up, { turn: pop > 0 ? Math.sin(pop * 5) * 0.5 : 0 }, () => {
      paint(ctx, 'M-28 26V-14Q-34-34-14-34H14Q34-34 28-14V26Z', '#b9692b', 3);
      paint(ctx, 'M-20 26V-13Q-24-26-10-26H10Q24-26 20-13V26Z', '#f3d79e', 0);
      dot(ctx, -8, -6, 2.6, 3.4, INK);
      dot(ctx, 8, -6, 2.6, 3.4, INK);
      if (pop > 0) dot(ctx, 0, 7, 5, 6, INK);
      else paint(ctx, 'M-6 6Q0 11 6 6', null, 2.6);
    });
    paint(ctx, 'M-52 0V-66Q-50-82-34-82H34Q50-82 52-66V0Z', '#ff632c', 3.2);
    paint(ctx, 'M24-80H34Q50-80 50-66V-2H24Z', '#d14e32', 0);
    paint(ctx, 'M-36-80H36', null, 6);
    paint(ctx, 'M-52 0V-66Q-50-82-34-82H34Q50-82 52-66V0Z', null, 3.2);
    dot(ctx, -28, -26, 9, 9, '#fff9ee', 2.6);
    paint(ctx, `M-28-26L${-28 + Math.cos(time) * 6} ${-26 + Math.sin(time) * 6}`, null, 2.4);
    paint(ctx, pop > 0 ? 'M52-62H66' : 'M52-28H66', null, 7);
  });
};

const surface = (ctx, left, right, drop) => {
  for (let x = left; x <= right; x += STEP) ctx.lineTo(x, heightAt(x) + (drop ? drop(x) : 0));
};

const chevrons = (ctx, x, strong, time) => {
  for (let i = 0; i < 4; i++) {
    const px = x + 210 + i * 74;
    const blink = 0.35 + 0.65 * Math.max(0, Math.sin(time * 5 - i * 0.9));
    at(ctx, px, heightAt(px) + 30, { turn: Math.atan(slopeAt(px)), alpha: strong * blink }, () =>
      paint(ctx, 'M-12-12L6 0L-12 12', null, 9, '#ff632c'),
    );
  }
};

export const createGround = (night, signs) => {
  const colors = night ? NIGHT : DAY;
  const tile = crumbTile(colors);
  let pattern = null;

  const slab = (ctx, left, right, bottom) => {
    const deep = x => 92 + Math.sin(x / 61) * 11 + Math.sin(x / 23) * 6;
    ctx.beginPath();
    ctx.moveTo(left, bottom);
    surface(ctx, left, right);
    ctx.lineTo(right, heightAt(right));
    ctx.lineTo(right, bottom);
    ctx.closePath();
    ctx.fillStyle = pattern;
    ctx.fill();
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(left, heightAt(left));
    surface(ctx, left, right);
    ctx.lineTo(right, heightAt(right));
    for (let x = right; x >= left; x -= STEP) ctx.lineTo(x, heightAt(x) + deep(x));
    ctx.closePath();
    ctx.fillStyle = colors.butter;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    surface(ctx, left, right, x => deep(x) - 14);
    ctx.lineCap = 'butt';
    ctx.lineWidth = 14;
    ctx.strokeStyle = colors.shade;
    ctx.stroke();
    ctx.beginPath();
    surface(ctx, left, right, () => 11);
    ctx.lineWidth = 11;
    ctx.strokeStyle = colors.light;
    ctx.stroke();
    ctx.beginPath();
    surface(ctx, left, right);
    ctx.lineTo(right, heightAt(right));
    ctx.lineCap = 'round';
    ctx.lineWidth = 3.6;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };

  const gorge = (ctx, a, b, bottom, time) => {
    const y = heightAt(a);
    const level = y + 300;
    const back = new Path2D(
      `M${a - 4} ${bottom}V${y + 96}C${a + 120} ${y + 70} ${a + 190} ${y + 180} ${a + 330} ${y + 186}S${b - 260} ${y + 120} ${b - 170} ${y + 104}S${b - 40} ${y + 60} ${b + 4} ${y + 74}V${bottom}Z`,
    );
    paint(ctx, back, colors.ryeDark, 3);
    paint(
      ctx,
      `M${a + 90} ${y + 190}q60 40 150 44M${b - 330} ${y + 210}q90 0 150-46`,
      null,
      5,
      colors.rye,
    );
    if (bottom < level) return;
    ctx.fillStyle = colors.milk;
    ctx.fillRect(a - 4, level, b - a + 8, bottom - level);
    ctx.beginPath();
    ctx.moveTo(a - 4, level);
    for (let x = a; x < b; x += 60)
      ctx.quadraticCurveTo(x + 30, level + Math.sin(time * 2 + x) * 9, x + 60, level);
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
    waves(ctx, a + 30, b - 70, level + 44, time, { color: '#b9d9ea', width: 4, gap: 130 });
    waves(ctx, a + 60, b - 70, level + 110, -time, { color: '#b9d9ea', width: 4, gap: 170 });
  };

  return {
    water: (ctx, left, right, bottom, time) => {
      if (right < LIP) return;
      ctx.fillStyle = colors.sea[0];
      ctx.fillRect(LIP - 20, SEA, right - LIP + 40, bottom - SEA);
      ctx.fillStyle = colors.sea[1];
      ctx.fillRect(LIP - 20, SEA + 90, right - LIP + 40, bottom - SEA);
      waves(ctx, LIP, right, SEA + 2, time, { color: colors.sea[2], width: 4, gap: 120 });
      waves(ctx, LIP, right, SEA + 48, -time, { color: colors.sea[2], gap: 190 });
      waves(ctx, LIP, right, SEA + 130, time, { color: colors.sea[0], gap: 230 });
    },
    draw: (ctx, { left, top, width, height }, time, { pop, help, hold }) => {
      pattern ??= ctx.createPattern(tile, 'repeat');
      const from = Math.floor(left / STEP) * STEP - STEP;
      const to = Math.min(LIP, left + width + STEP * 2);
      const bottom = top + height + 30;
      const [a, b] = BRIDGE;
      plants(ctx, from, to, time);
      for (const [i, x] of SIGNS.entries())
        if (x > from - 200 && x < to + 200)
          sign(ctx, x, heightAt(x) + 6, signs[i], { size: 30, pole: 74, turn: -0.03 });
      if (to > TOASTER - 100 && from < TOASTER + 400) toaster(ctx, pop, time);
      if (to > a && from < b) gorge(ctx, a, b, bottom, time);
      if (from < a) slab(ctx, from, Math.min(a, to), bottom);
      if (to > b) slab(ctx, Math.max(b, from), to, bottom);
      if (left + width > LIP) paint(ctx, DRIP, colors.butter, 3);
      if (to > a - 120 && from < b + 100) knife(ctx, time);
      DROPS.forEach(([x], index) => {
        if (x > from - 500 && x < to && (index < 2 || help) && x !== b)
          chevrons(ctx, x, hold ? 0.9 : 1, time);
      });
    },
  };
};
