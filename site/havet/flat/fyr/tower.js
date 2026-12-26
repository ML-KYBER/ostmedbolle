import { INK, at, bake, chance, dot, line, paint } from '../draw.js';

export const ROOM = 330;
export const TOP = -ROOM * 3;
const WALL = 220;
const LEFT = -330;
const UP = -1420;
const WIDE = 660;
const HIGH = 1600;

export const STEPS = [
  [-190, 0],
  [-70, 0],
  [168, -ROOM],
  [70, -ROOM],
  [-168, -ROOM * 2],
  [-70, -ROOM * 2],
  [168, TOP],
  [62, TOP],
];

const stair = (ctx, [ax, ay], [bx, by]) => {
  const count = 11;
  const dx = (bx - ax) / count;
  const dy = (by - ay) / count;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  for (let i = 0; i < count; i++) {
    ctx.lineTo(ax + dx * i, ay + dy * (i + 1));
    ctx.lineTo(ax + dx * (i + 1), ay + dy * (i + 1));
  }
  ctx.lineTo(bx, by + 26);
  ctx.lineTo(ax + dx * 1.2, ay);
  ctx.closePath();
  ctx.fillStyle = '#d9a066';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  line(
    ctx,
    [
      [ax + dx * 0.5, ay + dy - 58],
      [bx - dx * 0.4, by - 52],
    ],
    6,
  );
  line(
    ctx,
    [
      [ax + dx * 0.5, ay + dy - 58],
      [bx - dx * 0.4, by - 52],
    ],
    2.4,
    '#d14e32',
  );
  for (let i = 0; i < count; i += 2)
    line(
      ctx,
      [
        [ax + dx * (i + 0.5), ay + dy * (i + 1)],
        [ax + dx * (i + 0.5), ay + dy * (i + 1) - 54],
      ],
      2.4,
    );
};

export const island = ctx => {
  paint(
    ctx,
    'M-620 420C-560 200-470 150-400 92C-350 44-290 16-214 6Q0-14 214 6C300 18 350 60 410 110C480 160 560 230 620 420Z',
    '#97a1b6',
    3.4,
  );
  paint(
    ctx,
    'M-616 416C-540 230-420 150-300 120S-40 150 60 128S300 90 402 112C480 160 560 230 616 416Z',
    '#7c86a0',
    0,
  );
  paint(ctx, 'M-250 44l46 8M110 34l58 10M-60 62l34 5M250 62l40 16M-340 92l30 4', null, 3);
};

const porthole = (ctx, x, y, night) => {
  dot(ctx, x, y, 34, 34, '#d9a066', 3.2);
  dot(ctx, x, y, 25, 25, night ? '#2a3c78' : '#cfe3ee', 3);
  paint(ctx, `M${x - 25} ${y}H${x + 25}M${x} ${y - 25}V${y + 25}`, null, 3);
};

const shell = (ctx, night) => {
  const inner = night ? ['#cdb48f', '#c0a582'] : ['#fbeed3', '#f0dcb8'];
  ctx.fillStyle = inner[0];
  ctx.fillRect(-WALL, TOP, WALL * 2, ROOM * 3);
  ctx.fillStyle = inner[1];
  ctx.fillRect(WALL - 70, TOP, 70, ROOM * 3);
  for (let i = 0; i < 34; i++) {
    const x = -190 + chance(i) * 350;
    const y = -20 - chance(i + 40) * (ROOM * 3 - 40);
    paint(ctx, `M${x} ${y}h24v11`, null, 2.2, inner[1] === '#f0dcb8' ? '#e2c89c' : '#a98c6a');
  }
  for (let i = 0; i < 6; i++) {
    const y = TOP + (i * ROOM) / 2;
    for (const side of [-1, 1]) {
      ctx.fillStyle = i % 2 ? '#fff9ee' : '#d14e32';
      ctx.fillRect(side < 0 ? -WALL - 34 : WALL, y, 34, ROOM / 2);
    }
  }
  for (const x of [-WALL - 34, WALL]) paint(ctx, `M${x} 0V${TOP}H${x + 34}V0Z`, null, 3.4);
  porthole(ctx, -140, -220, night);
  porthole(ctx, -34, -ROOM - 246, night);
  porthole(ctx, -140, -ROOM * 2 - 220, night);
};

const floors = ctx => {
  const plank = (from, to, y) => {
    ctx.beginPath();
    ctx.rect(from, y, to - from, 20);
    ctx.fillStyle = '#a86a3c';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
    for (let x = from + 50; x < to - 10; x += 62)
      line(
        ctx,
        [
          [x, y + 2],
          [x, y + 18],
        ],
        2,
      );
  };
  plank(-WALL, WALL, 0);
  plank(-WALL, 96, -ROOM);
  plank(-96, WALL, -ROOM * 2);
  plank(-WALL, 96, TOP);
  stair(ctx, STEPS[1], STEPS[2]);
  stair(ctx, STEPS[3], STEPS[4]);
  stair(ctx, STEPS[5], STEPS[6]);
};

const furniture = ctx => {
  paint(ctx, 'M-214 2V-92Q-210-124-180-124T-146-92V2Z', '#3f9b6b', 3);
  dot(ctx, -156, -52, 4, 4, '#ffb43f', 2);
  paint(ctx, 'M30-10H64V0H30ZM36-10V-34H60V-10', '#c98f5e', 2.6);
  const bed = -ROOM;
  paint(ctx, `M-208 ${bed}V${bed - 74}M-66 ${bed}V${bed - 46}`, null, 9);
  paint(ctx, `M-206 ${bed - 34}H-68V${bed - 14}H-206Z`, '#fff9ee', 3);
  paint(ctx, `M-206 ${bed - 18}H-68V${bed - 6}H-206Z`, '#a86a3c', 3);
  at(ctx, 118, -ROOM - 268, { turn: 0 }, () => {
    paint(ctx, 'M-34-14L0-34L34-14', null, 2.6);
    dot(ctx, 0, -34, 3.4, 3.4, INK);
  });
  const table = -ROOM * 2;
  paint(ctx, `M64 ${table}V${table - 62}M176 ${table}V${table - 62}`, null, 9);
  paint(ctx, `M64 ${table}V${table - 62}M176 ${table}V${table - 62}`, null, 3.6, '#a86a3c');
  paint(ctx, `M46 ${table - 74}H194V${table - 60}H46Z`, '#d9a066', 3);
};

const head = (ctx, night) => {
  paint(ctx, `M-270 ${TOP + 22}H270V${TOP + 2}H-270Z`, '#4a3d60', 3.4);
  ctx.fillStyle = night ? 'rgba(42,60,120,.75)' : 'rgba(214,234,244,.8)';
  ctx.fillRect(-170, TOP - 220, 340, 222);
  paint(
    ctx,
    `M-170 ${TOP}V${TOP - 220}M-86 ${TOP}V${TOP - 220}M86 ${TOP}V${TOP - 220}M170 ${TOP}V${TOP - 220}`,
    null,
    5,
  );
  paint(
    ctx,
    `M-206 ${TOP - 216}Q-180 ${TOP - 330} 0 ${TOP - 346}Q180 ${TOP - 330} 206 ${TOP - 216}Z`,
    '#d14e32',
    3.4,
  );
  paint(
    ctx,
    `M60 ${TOP - 218}Q90 ${TOP - 300} 40 ${TOP - 340}Q180 ${TOP - 316} 204 ${TOP - 218}Z`,
    '#b03d26',
    0,
  );
  paint(
    ctx,
    `M-206 ${TOP - 216}Q-180 ${TOP - 330} 0 ${TOP - 346}Q180 ${TOP - 330} 206 ${TOP - 216}Z`,
    null,
    3.4,
  );
  paint(ctx, `M0 ${TOP - 346}V${TOP - 384}`, null, 5);
  dot(ctx, 0, TOP - 390, 9, 9, '#ffb43f', 3);
  paint(
    ctx,
    `M-262 ${TOP}V${TOP - 58}M-216 ${TOP}V${TOP - 58}M216 ${TOP}V${TOP - 58}M262 ${TOP}V${TOP - 58}`,
    null,
    4,
  );
  paint(
    ctx,
    `M-268 ${TOP - 58}H-172M172 ${TOP - 58}H268M-268 ${TOP - 30}H-172M172 ${TOP - 30}H268`,
    null,
    4,
  );
};

export const createTower = (scale, night) => {
  const still = bake(WIDE, HIGH, scale, ctx => {
    ctx.translate(-LEFT, -UP);
    shell(ctx, night);
    head(ctx, night);
    floors(ctx);
    furniture(ctx);
  });
  return ctx => ctx.drawImage(still, LEFT, UP, WIDE, HIGH);
};
