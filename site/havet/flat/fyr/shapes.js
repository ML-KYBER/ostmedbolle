import { INK, at, dot, paint } from '../draw.js';

const cheese = ctx => {
  paint(ctx, 'M-170 0C-160-70-110-128-30-140C60-150 130-100 170 0Z', '#ffb43f', 3);
  paint(ctx, 'M60-128C110-100 140-50 150 0H170C130-100 100-124 60-130Z', '#dd8a25', 0);
  paint(ctx, 'M-140-34C-120-84-80-116-30-126', null, 9, '#ffd27a');
  for (const [x, y, r] of [
    [-70, -56, 22],
    [10, -92, 17],
    [54, -40, 25],
    [-20, -24, 13],
    [-118, -18, 10],
    [104, -66, 11],
  ])
    dot(ctx, x, y, r, r * 0.92, '#c97a12', 2.6);
};

const butter = (ctx, time) => {
  paint(
    ctx,
    'M-140 0C-110-20-96-110-52-150C-30-172 6-170 24-140C44-104 60-120 84-86C110-46 116-16 150 0Z',
    '#ffe27f',
    3,
  );
  paint(
    ctx,
    'M24-140C44-104 60-120 84-86C110-46 116-16 150 0H96C100-50 60-70 40-88C24-104 30-124 24-140Z',
    '#f0c84a',
    0,
  );
  paint(
    ctx,
    'M-52-150C-30-172 6-170 24-140C10-120 4-134-8-112C-18-130-30-108-52-150Z',
    '#fff9ee',
    2.6,
  );
  const shine = 0.6 + 0.4 * Math.sin(time * 4);
  at(ctx, -62, -84, { sx: shine, turn: time * 0.4 }, () =>
    paint(ctx, 'M0-28Q2-2 28 0Q2 2 0 28Q-2 2-28 0Q-2-2 0-28Z', '#fff', 0),
  );
};

const mill = (ctx, time) => {
  paint(ctx, 'M-150 0Q-60-46 20-40T150 0Z', '#e8bf55', 3);
  for (let i = -4; i < 5; i++) paint(ctx, `M${i * 28 + 8}-10v-24`, null, 3, '#c97a12');
  paint(ctx, 'M-30-34L-20-128H20L30-34Z', '#fff9ee', 3);
  paint(ctx, 'M8-128H20L30-34H12Z', '#e2d3b8', 0);
  paint(ctx, 'M-26-126Q0-168 26-126Z', '#d14e32', 3);
  at(ctx, 0, -128, { turn: time * 0.9 }, () => {
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      paint(ctx, 'M0 0V-74M0-22H18V-74H0', '#fff9ee', 2.6);
      paint(ctx, 'M0-40H18M0-56H18', null, 1.8);
    }
    dot(ctx, 0, 0, 6, 6, '#ffb43f', 2.6);
  });
};

const wreck = ctx =>
  at(ctx, 0, 0, { turn: -0.16 }, () => {
    paint(ctx, 'M-2 6V-150M-34-108H36', null, 7);
    paint(ctx, 'M-2 6V-150M-34-108H36', null, 2.6, '#8a5a3a');
    paint(ctx, 'M-2-146L-30-134L-2-122Z', '#97a1b6', 2.6);
    paint(ctx, 'M-32-106L-70 0M36-106L74-4', null, 2);
    paint(ctx, 'M34 14L48-52L124-62L96 14Z', '#4a3d60', 3);
    paint(ctx, 'M44-34L118-42L114-28L41-20Z', '#ff632c', 2.4);
    dot(ctx, 74, -8, 7, 7, '#2b1d14');
  });

const storm = (ctx, time) => {
  const flash = Math.sin(time * 1.3) > 0.93 || Math.sin(time * 1.3 + 0.3) > 0.985;
  paint(
    ctx,
    'M-160-70C-190-120-140-160-100-142C-80-190-10-196 14-160C44-190 104-172 108-134C156-140 176-86 140-64C90-44-110-44-160-70Z',
    '#4a3d60',
    3,
  );
  paint(
    ctx,
    'M-160-70C-190-120-150-150-120-146C-130-110-80-80 0-84S120-90 158-96C160-82 154-70 140-64C90-44-110-44-160-70Z',
    '#3b2a3f',
    0,
  );
  if (flash) paint(ctx, 'M-60-58L-82-22H-62L-80 8L-36-32H-56L-40-58Z', '#ffe27f', 2.6);
  dot(ctx, 10, -112, 13, 15, '#fff9ee', 2.6);
  dot(ctx, 54, -112, 13, 15, '#fff9ee', 2.6);
  const look = Math.sin(time * 0.7) * 5;
  dot(ctx, 10 + look, -110, 5, 7, INK);
  dot(ctx, 54 + look, -110, 5, 7, INK);
  const curl = Math.sin(time * 1.4) * 8;
  paint(
    ctx,
    `M96 6C94-34 ${120 + curl}-44 ${116 + curl}-70C${112 + curl}-88 ${90 + curl}-84 ${94 + curl}-70`,
    null,
    19,
  );
  paint(
    ctx,
    `M96 6C94-34 ${120 + curl}-44 ${116 + curl}-70C${112 + curl}-88 ${90 + curl}-84 ${94 + curl}-70`,
    null,
    13,
    '#ffb43f',
  );
};

export const GLIMPSES = [
  { id: 'ost', x: -1040, y: 8, size: 1, draw: cheese },
  { id: 'hvede', x: -590, y: 6, size: 1.05, draw: mill },
  { id: 'vrag', x: 190, y: 10, size: 1, draw: wreck },
  { id: 'smoer', x: 640, y: 8, size: 1.05, draw: butter },
  { id: 'storm', x: 990, y: 4, size: 1.05, draw: storm },
];

export const ship = (ctx, kind, { lit = false, time = 0 } = {}) => {
  const pane = lit ? '#ffe27f' : '#8f9bb5';
  if (kind === 0) {
    paint(ctx, 'M0-26V-122', null, 6);
    paint(ctx, 'M-6-32V-116C-30-88-52-62-62-36Z', '#fff9ee', 3);
    paint(ctx, 'M7-32V-104L48-36Z', '#ff632c', 3);
    paint(ctx, 'M-70-26H70C64-2 48 10 30 12H-34C-54 8-66-6-70-26Z', '#3f9b6b', 3);
    paint(ctx, 'M-66-14H66', null, 5, '#fff9ee');
    for (const x of [-32, 0, 32]) dot(ctx, x, -2, 6, 6, pane, 2.4);
  } else if (kind === 1) {
    paint(ctx, 'M2-52V-92H26V-52Z', '#d14e32', 3);
    paint(ctx, 'M2-82H26V-72H2Z', '#fff9ee', 0);
    if (lit)
      for (let i = 0; i < 3; i++) {
        const k = (time * 0.5 + i / 3) % 1;
        dot(
          ctx,
          14 - k * 40,
          -100 - k * 34,
          6 + k * 9,
          6 + k * 8,
          `rgba(255,255,255,${0.7 - k * 0.7})`,
        );
      }
    paint(ctx, 'M-44-28V-54H46V-28Z', '#fff9ee', 3);
    for (const x of [-30, -8, 14, 34]) paint(ctx, `M${x - 6}-46h12v11h-12Z`, pane, 2.4);
    paint(ctx, 'M-84-30H80L66 12H-66Z', '#4a3d60', 3);
    paint(ctx, 'M-78-12H74L71-2H-74Z', '#ff632c', 0);
  } else {
    paint(ctx, 'M-46-24V-92M-46-90L-6-40', null, 3.4);
    paint(ctx, 'M10-26V-70H48V-26Z', '#fff9ee', 3);
    paint(ctx, 'M4-70H54L48-82H12Z', '#d14e32', 3);
    paint(ctx, 'M18-60H30V-46H18ZM36-60H44V-46H36Z', pane, 2.4);
    paint(ctx, 'M-66-34C-40-22 40-24 72-40C70-10 58 12 40 12H-40C-58 6-66-12-66-34Z', '#4aa4dc', 3);
    paint(ctx, 'M-64-20C-30-8 30-8 70-24', null, 4, '#fff9ee');
    dot(ctx, -30, 0, 6, 6, pane, 2.4);
    dot(ctx, 0, 1, 6, 6, pane, 2.4);
  }
};

export const rock = ctx => {
  paint(
    ctx,
    'M-104 16C-96-50-70-64-54-104C-40-138-10-130-2-96C10-112 40-100 44-66C70-64 92-30 104 16Z',
    '#97a1b6',
    3.2,
  );
  paint(ctx, 'M-2-96C10-112 40-100 44-66C70-64 92-30 104 16H36C40-30 10-50-2-96Z', '#7c86a0', 0);
  paint(ctx, 'M-60-40l16 14M-26-84l8 16M-40-4l24 6', null, 2.8);
  paint(ctx, 'M-58-104Q-50-124-36-124T-16-112', null, 7, '#fff9ee');
};

export const harbour = (ctx, warm) => {
  paint(ctx, 'M-60-34H220V-20H-60Z', '#d9a066', 3);
  for (const x of [-46, 20, 86, 152]) paint(ctx, `M${x}-20V22H${x + 13}V-20Z`, '#a86a3c', 2.8);
  paint(ctx, 'M60-34V-104L108-146L156-104V-34Z', '#d14e32', 3);
  paint(ctx, 'M50-98L108-150L166-98', null, 9);
  paint(ctx, 'M50-98L108-150L166-98', null, 4, '#4a3d60');
  paint(ctx, 'M88-34V-78H128V-34Z', warm ? '#ffe27f' : '#3b2a3f', 3);
  dot(ctx, 108, -106, 9, 9, '#ffe27f', 2.4);
  paint(ctx, 'M-36-34V-92', null, 5);
  dot(ctx, -36, -98, 22, 22, 'rgba(255,226,127,.35)');
  dot(ctx, -36, -98, 9, 10, '#ffe27f', 2.6);
};
