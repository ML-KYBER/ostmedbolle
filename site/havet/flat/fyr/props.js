import { INK, at, dot, paint } from '../draw.js';
import { ROOM, TOP } from './tower.js';

const PEAR =
  'M0-26C8-26 9-16 11-10C15-3 18 2 17 9C16 18 8 21 0 21S-16 18-17 9C-18 2-15-3-11-10C-9-16-8-26 0-26Z';

const pear = (ctx, x, y, { size = 1, turn = 0, bitten = false, fill = '#c9cf5a' } = {}) =>
  at(ctx, x, y, { sx: size, turn }, () => {
    paint(ctx, 'M0-25Q1-33 6-36', null, 5);
    paint(ctx, PEAR, fill, 3);
    paint(ctx, 'M4 17C12 15 14 8 12 1', null, 3, '#a3aa3c');
    if (!bitten) return;
    paint(ctx, 'M20-8C12-10 6-4 8 2C4 5 6 12 13 12L22 10Z', '#fff9ee', 2.6);
  });

export const feather = (ctx, x, y, turn = 0, size = 1) =>
  at(ctx, x, y, { sx: size, turn }, () => {
    paint(ctx, 'M-26 6C-18-10 6-18 28-10C18 4-4 14-22 9Z', '#fff', 2.6);
    paint(ctx, 'M14-13C22-13 25-12 28-10C24-5 20-2 15 1Z', '#97a1b6', 0);
    paint(ctx, 'M-36 12Q-10 0 22-8M-6 2l-4-7M4-2l-3-7M-8 3l6 6', null, 2.2);
  });

export const holder = (ctx, lit, time) => {
  const y = TOP;
  paint(ctx, `M-30 ${y}L-18 ${y - 40}H18L30 ${y}Z`, '#97a1b6', 3);
  paint(ctx, `M-26 ${y - 40}H26V${y - 50}H-26Z`, '#c3cad8', 3);
  paint(
    ctx,
    `M-24 ${y - 50}Q-40 ${y - 92}-22 ${y - 128}M24 ${y - 50}Q40 ${y - 92} 22 ${y - 128}`,
    null,
    6,
  );
  paint(
    ctx,
    `M-24 ${y - 50}Q-40 ${y - 92}-22 ${y - 128}M24 ${y - 50}Q40 ${y - 92} 22 ${y - 128}`,
    null,
    2.4,
    '#ffb43f',
  );
  if (lit)
    dot(
      ctx,
      0,
      y - 82,
      58 + Math.sin(time * 9) * 3,
      58 + Math.sin(time * 9) * 3,
      'rgba(255,226,127,.45)',
    );
};

export const lamp = (ctx, x, y, size = 1, lit = true) =>
  at(ctx, x, y, { sx: size }, () => {
    paint(ctx, 'M-9-20Q0-40 9-20', null, 3);
    paint(ctx, 'M-15-20H15L11-28H-11Z', '#d14e32', 3);
    paint(ctx, 'M-13-20H13V14H-13Z', lit ? '#ffe27f' : '#c3cad8', 3);
    paint(ctx, 'M0 8C-7 4-4-6 0-12C4-6 7 4 0 8Z', '#ff632c', 0);
    paint(ctx, 'M-16 14H16V20H-16Z', '#d14e32', 3);
  });

export const sway = (ctx, moods, time, text) => {
  const boots = moods.boots;
  const hop = Math.max(0, Math.sin(boots * 9)) * 26 * Math.max(0, 1 - boots / 1.4);
  for (const [x, lift, tilt] of [
    [88, hop, -1],
    [122, Math.max(0, Math.sin(boots * 9 - 1.4)) * 22 * Math.max(0, 1 - boots / 1.5), 1],
  ])
    at(ctx, x, -2 - lift, { turn: lift * 0.012 * tilt }, () => {
      paint(ctx, 'M-11 0V-40H9V-14Q28-14 28 0Z', '#ffb43f', 3);
      paint(ctx, 'M-11-34H9M-11-2H28', null, 2.6, '#c97a12');
      paint(ctx, 'M-11 0V-40H9V-14Q28-14 28 0Z', null, 3);
    });
  const bow = Math.sin(moods.boots * 14) * 14 * Math.max(0, 1 - moods.boots / 1.6);
  paint(ctx, `M196-2Q${190 - bow}-120 ${150 - bow}-214`, null, 5);
  paint(ctx, `M196-2Q${190 - bow}-120 ${150 - bow}-214`, null, 2, '#d9a066');
  paint(ctx, `M${150 - bow}-214Q${138 + bow}-170 ${146 + bow * 1.4}-150`, null, 1.8);
  paint(ctx, `M${146 + bow * 1.4}-150q8 12 0 16t-6-6`, null, 2.4);
  const bed = -ROOM;
  const puff = Math.sin(moods.bed * 10) * 10 * Math.max(0, 1 - moods.bed / 1.3);
  paint(
    ctx,
    `M-168 ${bed - 34}Q-160 ${bed - 52 - puff} -120 ${bed - 50 - puff}T-68 ${bed - 34}Z`,
    '#2f86c4',
    3,
  );
  paint(
    ctx,
    `M-204 ${bed - 34}Q-206 ${bed - 56 + puff * 0.6}-184 ${bed - 54 + puff * 0.6}T-164 ${bed - 34}Z`,
    '#fff',
    3,
  );
  const swing = Math.sin(moods.bed * 6) * 0.2 * Math.max(0, 1 - moods.bed / 2.4);
  at(ctx, 118, -ROOM - 302, { turn: swing }, () => {
    const [a, b, c, ...rest] = text.split(' ');
    paint(ctx, 'M-60 24L0 0L60 24', null, 2.4);
    ctx.beginPath();
    ctx.roundRect(-84, 22, 168, 88, 7);
    ctx.fillStyle = '#fff9ee';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = "400 26px 'Caveat Brush', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(a, 0, 40);
    ctx.fillText(`${b} ${c}`, 0, 66);
    ctx.fillText(rest.join(' '), 0, 92);
  });
  const top = -ROOM * 2 - 74;
  const roll = Math.min(1, moods.pears / 0.9);
  const fall = moods.pears > 0.55 ? Math.min(1, (moods.pears - 0.55) / 0.35) : 0;
  pear(ctx, 104, top - 30, { turn: -0.3 });
  pear(ctx, 134, top - 32, { turn: 0.25, fill: '#d9c04a' });
  pear(ctx, 120, top - 44, {
    turn: 0.05 + Math.sin(moods.pears * 12) * 0.2 * (1 - roll),
    bitten: true,
  });
  paint(
    ctx,
    `M84 ${top - 26}H156Q150 ${top} 132 ${top}H108Q90 ${top} 84 ${top - 26}Z`,
    '#4aa4dc',
    3,
  );
  paint(ctx, `M94 ${top - 14}h52`, null, 3, '#fff9ee');
  pear(ctx, 66 - roll * 34, top - 18 + fall * fall * 72, {
    size: 0.86,
    turn: -roll * 4,
    fill: '#d9c04a',
  });
  feather(
    ctx,
    174,
    top - 8 - Math.sin(Math.min(1, moods.pears / 1.8) * Math.PI) * 46,
    0.2 + Math.sin(time * 2) * 0.05,
  );
};
