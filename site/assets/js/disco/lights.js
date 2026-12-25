import { disco } from '../core/state.js';
import { reducedMotion } from '../core/config.js';
import { toRgba } from '../core/utils.js';

const LENGTH = 512;
const BREADTH = 224;
const SPOTS = 190;

const DAY = [
  [240, 238, 176],
  [240, 92, 170],
  [240, 196, 74],
  [206, 134, 240],
];
const NIGHT = [
  [70, 232, 240],
  [240, 72, 186],
  [150, 108, 240],
  [64, 240, 196],
];

const beamSprites = new Map();
const spotSprites = new Map();

const newCanvas = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

const beamSprite = color => {
  const key = String(color);
  if (beamSprites.has(key)) return beamSprites.get(key);
  const canvas = newCanvas(LENGTH, BREADTH);
  const ctx = canvas.getContext('2d');
  const fade = ctx.createLinearGradient(0, 0, LENGTH, 0);
  fade.addColorStop(0, toRgba(color, 0.1));
  fade.addColorStop(0.6, toRgba(color, 0.065));
  fade.addColorStop(1, toRgba(color, 0));
  ctx.fillStyle = fade;
  for (let step = 0; step < 16; step++) {
    const half = step < 10 ? 1 - step * 0.03 : 0.5 - (step - 10) * 0.04;
    const y = (BREADTH / 2) * half;
    ctx.beginPath();
    ctx.moveTo(0, BREADTH / 2 - 3 * half);
    ctx.lineTo(LENGTH, BREADTH / 2 - y);
    ctx.lineTo(LENGTH, BREADTH / 2 + y);
    ctx.lineTo(0, BREADTH / 2 + 3 * half);
    ctx.fill();
  }
  beamSprites.set(key, canvas);
  return canvas;
};

const spotSprite = color => {
  const key = String(color);
  if (spotSprites.has(key)) return spotSprites.get(key);
  const canvas = newCanvas(64, 64);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = toRgba(color, 0.3);
  for (const inset of [2, 4, 6, 8, 10]) {
    ctx.beginPath();
    ctx.roundRect(inset, inset, 64 - 2 * inset, 64 - 2 * inset, 16 - inset / 2);
    ctx.fill();
  }
  spotSprites.set(key, canvas);
  return canvas;
};

const scatter = index => {
  const value = Math.sin(index * 91.7) * 43758.5453;
  return value - Math.floor(value);
};

const spots = Array.from({ length: SPOTS }, (_, i) => ({
  turn: i * 2.39996,
  tilt: -0.45 + 1.4 * ((i + 0.5) / SPOTS),
  size: 0.7 + 0.6 * scatter(i),
  color: i % 4,
  lean: scatter(i + 7) * 0.5 - 0.25,
}));

const WHITE = [255, 250, 235];

export function createLights(view, airCtx, glowCtx) {
  const beams = () => {
    const { width, height, ground, speakers, scroll } = view;
    const list = [
      { x: 0.03 * width, y: -20, aim: [0.42, 0.85], sway: 0.2, speed: 1, color: 0, front: 1 },
      { x: 0.97 * width, y: -20, aim: [0.58, 0.85], sway: 0.2, speed: 1, color: 1, front: 1 },
      { x: 0.2 * width, y: ground, aim: [0.08, 0], sway: 0.26, speed: 0.5, color: 2 },
      { x: 0.8 * width, y: ground, aim: [0.92, 0], sway: 0.26, speed: 0.5, color: 3 },
    ];
    if (width >= 700)
      list.push(
        { x: -20, y: 0.1 * height, aim: [0.86, 0.8], sway: 0.16, speed: 0.75, color: 3, front: 1 },
        {
          x: width + 20,
          y: 0.1 * height,
          aim: [0.14, 0.8],
          sway: 0.16,
          speed: 0.75,
          color: 2,
          front: 1,
        },
      );
    const left = speakers.x - scroll;
    if (left > -speakers.width && left < width)
      for (const [share, lean, color] of [
        [0.15, -0.22, 1],
        [0.85, 0.22, 0],
      ])
        list.push({
          x: left + share * speakers.width,
          y: speakers.y + 0.1 * speakers.height,
          aim: [(left + share * speakers.width) / width + lean, -0.1],
          sway: 0.3,
          speed: 1,
          color,
        });
    return list;
  };

  const drawBeam = (ctx, beam, index, alpha) => {
    const { width, height, night } = view;
    const beat = reducedMotion ? 1 : disco.beat;
    const angle =
      Math.atan2(beam.aim[1] * height - beam.y, beam.aim[0] * width - beam.x) +
      Math.sin((Math.PI / 4) * beat * beam.speed + index * 1.7) * beam.sway;
    const length = Math.hypot(width, height) * 1.05;
    const breadth = Math.max(length * 0.2, 130);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ctx.save();
    ctx.transform(cos, sin, -sin, cos, beam.x, beam.y);
    for (const [palette, share] of [
      [DAY, 1 - night],
      [NIGHT, night],
    ]) {
      if (!share) continue;
      ctx.globalAlpha = alpha * share;
      ctx.drawImage(beamSprite(palette[beam.color]), 0, -breadth / 2, length, breadth);
    }
    ctx.restore();
  };

  const drawSpots = alpha => {
    const { ball, width, height, night } = view;
    const reach = Math.max(width * 0.5, height * 0.55);
    const size = Math.max(7, Math.min(width, height) * 0.0125);
    const spin = reducedMotion ? 0.4 : disco.t * 0.42;
    const palette = night > 0.5 ? NIGHT : DAY;
    for (const spot of spots) {
      const turn = spot.turn + spin;
      const depth = Math.cos(turn);
      if (depth < 0.22) continue;
      const x = ball.x + Math.tan(turn) * reach * 0.62;
      const y = ball.y + (Math.tan(spot.tilt) / depth) * reach * 0.62;
      if (x < -60 || x > width + 60 || y < -60 || y > height + 60) continue;
      const wide = (size * spot.size) / depth ** 0.8;
      const tall = (size * spot.size) / depth ** 0.35;
      glowCtx.save();
      glowCtx.globalAlpha = alpha * Math.min(1, (depth - 0.22) * 4);
      glowCtx.translate(x, y);
      glowCtx.rotate(spot.lean + Math.sin(turn) * 0.35);
      glowCtx.drawImage(
        spotSprite(spot.color < 2 ? WHITE : palette[spot.color - 1]),
        -wide,
        -tall,
        wide * 2,
        tall * 2,
      );
      glowCtx.restore();
    }
  };

  return {
    draw() {
      const light = view.pace.light;
      airCtx.clearRect(0, 0, view.width, view.height);
      glowCtx.globalCompositeOperation = 'source-over';
      glowCtx.fillStyle = '#000';
      glowCtx.fillRect(0, 0, view.width, view.height);
      if (light < 0.002) return;
      airCtx.globalCompositeOperation = 'screen';
      glowCtx.globalCompositeOperation = 'lighter';
      beams().forEach((beam, i) => {
        drawBeam(airCtx, beam, i, light * 1.1);
        if (beam.front) drawBeam(glowCtx, beam, i, light * 0.24);
      });
      drawSpots(light * 0.4);
      glowCtx.globalAlpha = 1;
    },
  };
}
