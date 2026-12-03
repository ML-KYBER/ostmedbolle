import { ctx, lightsCtx } from './dom.js';
import { disco, state } from './state.js';
import { DISCO_COLORS, DISCO_SECONDS, INK, reducedMotion } from './config.js';
import { clamp, toRgba } from './utils.js';

const hash = (x, y, z) => {
  const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return value - Math.floor(value);
};

const easeBackOut = progress => 1 + 2.70158 * (progress - 1) ** 3 + 1.70158 * (progress - 1) ** 2;

let speckSprite = null;

export function drawLights() {
  lightsCtx.globalCompositeOperation = 'source-over';
  lightsCtx.clearRect(0, 0, state.width, state.height);
  const fade = disco.env;
  if (fade < 0.002) return;
  const beat = reducedMotion ? 0 : disco.beat,
    seconds = reducedMotion ? 0 : disco.t,
    bar = Math.floor(beat / 4),
    pulse = reducedMotion ? 0 : (1 - (beat % 1)) ** 2;
  const centerX = state.width / 2,
    centerY = disco.by,
    beamLength = Math.hypot(state.width, state.height) * 1.1;
  lightsCtx.globalCompositeOperation = 'lighter';
  const glow = lightsCtx.createRadialGradient(
    centerX,
    centerY,
    0,
    centerX,
    centerY,
    Math.max(state.width, state.height) * 0.85,
  );
  glow.addColorStop(
    0,
    toRgba(DISCO_COLORS[bar % DISCO_COLORS.length], fade * (0.2 + 0.08 * pulse)),
  );
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  lightsCtx.fillStyle = glow;
  lightsCtx.fillRect(0, 0, state.width, state.height);
  [
    [0.03, -0.02, 0.62, 0.8],
    [0.97, -0.02, 0.38, 0.8],
    [0.2, 1.02, 0.62, 0.15],
    [0.8, 1.02, 0.38, 0.15],
  ].forEach(([originX, originY, targetX, targetY], i) => {
    const x = originX * state.width,
      y = originY * state.height,
      angle =
        Math.atan2(targetY * state.height - y, targetX * state.width - x) +
        Math.sin(seconds * (0.9 + i * 0.23) + i * 1.9) * 0.45,
      halfWidth = 0.075,
      color = DISCO_COLORS[(i * 2 + bar) % DISCO_COLORS.length];
    const beam = lightsCtx.createRadialGradient(x, y, 0, x, y, beamLength);
    beam.addColorStop(0, toRgba(color, fade * (0.5 + 0.15 * pulse)));
    beam.addColorStop(1, toRgba(color, 0));
    lightsCtx.fillStyle = beam;
    lightsCtx.beginPath();
    lightsCtx.moveTo(x, y);
    lightsCtx.lineTo(
      x + Math.cos(angle - halfWidth) * beamLength,
      y + Math.sin(angle - halfWidth) * beamLength,
    );
    lightsCtx.lineTo(
      x + Math.cos(angle + halfWidth) * beamLength,
      y + Math.sin(angle + halfWidth) * beamLength,
    );
    lightsCtx.closePath();
    lightsCtx.fill();
  });
  if (!speckSprite) {
    speckSprite = document.createElement('canvas');
    speckSprite.width = speckSprite.height = 32;
    const speckCtx = speckSprite.getContext('2d'),
      gradient = speckCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,.55)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    speckCtx.fillStyle = gradient;
    speckCtx.fillRect(0, 0, 32, 32);
  }
  const rotation = reducedMotion ? 0.4 : seconds * 0.7,
    radiusX = Math.max(state.width, state.height) * 0.8,
    radiusY = state.height * 0.85;
  for (const dot of disco.specks) {
    const angle = dot.th + rotation,
      depth = Math.cos(angle);
    if (depth < 0.05) continue;
    const size = dot.r * (0.55 + 0.45 * depth);
    lightsCtx.globalAlpha =
      fade *
      Math.min(1, depth * 2.5) *
      (reducedMotion ? 0.8 : 0.7 + 0.3 * Math.sin(seconds * 5 + dot.th * 7));
    lightsCtx.drawImage(
      speckSprite,
      centerX + Math.sin(angle) * Math.cos(dot.ph) * radiusX - size * 2,
      centerY + Math.sin(dot.ph) * radiusY - size * 2,
      size * 4,
      size * 4,
    );
  }
  lightsCtx.globalAlpha = 1;
}

export function drawFloor() {
  const fade = disco.env,
    beat = reducedMotion ? 0 : disco.beat,
    beatIndex = Math.floor(beat),
    pulse = reducedMotion ? 1 : (1 - (beat - beatIndex)) ** 2,
    pattern = Math.floor(beatIndex / 4) % 3;
  const horizonY = state.height * 0.6,
    floorBottom = state.height * 1.06,
    cellWidth = state.width < 600 ? state.width / 6 : Math.min(state.width / 9, 150),
    depths = [1, 1.4, 1.85, 2.4, 3],
    columns = Math.ceil((1.5 * state.width) / cellWidth) + 1;
  const columnX = (i, depth) => state.width / 2 + (i * cellWidth) / depth,
    rowY = depth => horizonY + (floorBottom - horizonY) / depth,
    inset = 0.88;
  for (let row = 0; row < depths.length - 1; row++) {
    const rowTop = rowY(depths[row]),
      rowBottom = rowY(depths[row + 1]),
      rowMid = (rowTop + rowBottom) / 2;
    for (let column = -columns; column < columns; column++) {
      const topLeft = columnX(column, depths[row]),
        topRight = columnX(column + 1, depths[row]),
        bottomRight = columnX(column + 1, depths[row + 1]),
        bottomLeft = columnX(column, depths[row + 1]);
      if (Math.max(bottomLeft, bottomRight) < 0 || Math.min(bottomLeft, bottomRight) > state.width)
        continue;
      const lit =
        pattern === 0
          ? hash(column, row, beatIndex) < 0.4
          : pattern === 1
            ? (column + row + beatIndex) % 2 === 0
            : (((column - row + beatIndex) % 4) + 4) % 4 === 0;
      const midX = (topLeft + topRight + bottomLeft + bottomRight) / 4;
      ctx.beginPath();
      ctx.moveTo(midX + (topLeft - midX) * inset, rowMid + (rowTop - rowMid) * inset);
      ctx.lineTo(midX + (topRight - midX) * inset, rowMid + (rowTop - rowMid) * inset);
      ctx.lineTo(midX + (bottomRight - midX) * inset, rowMid + (rowBottom - rowMid) * inset);
      ctx.lineTo(midX + (bottomLeft - midX) * inset, rowMid + (rowBottom - rowMid) * inset);
      ctx.closePath();
      ctx.fillStyle = lit
        ? toRgba(
            DISCO_COLORS[Math.floor(hash(column, row, beatIndex + 50) * DISCO_COLORS.length)],
            fade * (0.6 + 0.4 * pulse),
          )
        : `rgba(255,255,255,${(0.06 * fade).toFixed(3)})`;
      ctx.fill();
    }
  }
}

export function drawBall(centerX, baseY, radius) {
  const seconds = disco.t,
    bar = Math.floor(disco.beat / 4);
  let y = baseY;
  if (!reducedMotion && seconds < 0.8)
    y = -radius * 2 + (baseY + radius * 2) * easeBackOut(clamp(seconds / 0.8, 0, 1));
  else if (!reducedMotion && seconds > DISCO_SECONDS - 0.5)
    y = baseY - (baseY + radius * 3) * ((seconds - DISCO_SECONDS + 0.5) / 0.5) ** 2;
  ctx.save();
  if (reducedMotion) ctx.globalAlpha = disco.env;
  ctx.strokeStyle = 'rgba(249,243,232,.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centerX, 0);
  ctx.lineTo(centerX, y - radius);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(centerX, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#3A3550';
  ctx.fill();
  ctx.save();
  ctx.clip();
  const rotation = reducedMotion ? 0.5 : seconds * 1.4,
    rows = 8,
    project = (lat, lon) => [
      centerX + radius * Math.cos(lat) * Math.sin(lon),
      y - radius * Math.sin(lat),
    ];
  ctx.strokeStyle = 'rgba(20,12,30,.55)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < rows; i++) {
    const latTop = -Math.PI / 2 + (Math.PI * i) / rows,
      latBottom = latTop + Math.PI / rows,
      latMid = (latTop + latBottom) / 2,
      tiles = Math.max(4, Math.round(18 * Math.cos(latMid))),
      halfWidth = Math.PI / tiles;
    for (let j = 0; j < tiles; j++) {
      const lon =
        ((((rotation + (2 * j + 1) * halfWidth + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) %
          (2 * Math.PI)) -
        Math.PI;
      if (Math.abs(lon) >= Math.PI / 2) continue;
      const lonStart = Math.max(-Math.PI / 2, lon - halfWidth),
        lonEnd = Math.min(Math.PI / 2, lon + halfWidth),
        shade = hash(i, j, 3);
      const lit = clamp(
          -0.45 * Math.cos(latMid) * Math.sin(lon) +
            0.55 * Math.sin(latMid) +
            0.7 * Math.cos(latMid) * Math.cos(lon),
          0,
          1,
        ),
        level = Math.round(70 + 150 * lit + 35 * shade);
      ctx.fillStyle =
        lit > 0.9 && shade > 0.5
          ? '#FFFFFF'
          : shade > 0.86
            ? toRgba(DISCO_COLORS[(j + bar) % DISCO_COLORS.length], 0.9)
            : `rgb(${level},${level},${Math.min(255, level + 18)})`;
      ctx.beginPath();
      ctx.moveTo(...project(latTop, lonStart));
      ctx.lineTo(...project(latTop, lonEnd));
      ctx.lineTo(...project(latBottom, lonEnd));
      ctx.lineTo(...project(latBottom, lonStart));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
  const shine = ctx.createRadialGradient(
    centerX - radius * 0.35,
    y - radius * 0.35,
    radius * 0.1,
    centerX,
    y,
    radius,
  );
  shine.addColorStop(0, 'rgba(255,255,255,.25)');
  shine.addColorStop(0.6, 'rgba(255,255,255,0)');
  shine.addColorStop(1, 'rgba(10,5,20,.45)');
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.arc(centerX, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = '#FFB43F';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(centerX - radius * 0.2, y - radius * 1.18, radius * 0.4, radius * 0.26, 3);
  ctx.fill();
  ctx.stroke();
  const glintSize = radius * 0.32 * (reducedMotion ? 1 : 0.6 + 0.4 * Math.sin(seconds * 9)),
    glintX = centerX - radius * 0.45,
    glintY = y - radius * 0.5;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const spike = i % 2 ? glintSize * 0.22 : glintSize,
      angle = (i * Math.PI) / 4;
    ctx.lineTo(glintX + Math.cos(angle) * spike, glintY + Math.sin(angle) * spike);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
