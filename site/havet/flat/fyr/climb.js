import { clamp } from '../../../assets/js/core/numbers.js';
import { smooth } from '../../../assets/js/core/easing.js';
import { bake, chance, dot, mix, near } from '../draw.js';
import { cloud, gull, sky, waves } from '../things.js';
import { walkFrame } from '../walker.js';
import { feather, holder, lamp, sway } from './props.js';
import { STEPS, TOP, createTower, island } from './tower.js';

const PACE = 212;
const LIT = 1.75;
const LEGS = STEPS.slice(1).map(([x, y], i) => Math.hypot(x - STEPS[i][0], y - STEPS[i][1]));
const WHOLE = LEGS.reduce((a, b) => a + b, 0);
const MOODS = [
  ['boots', 300],
  ['bed', 640],
  ['pears', 1120],
];

const DAY = {
  sky: [
    [0, '#9db9cc'],
    [1, '#c6d7de'],
  ],
  sea: ['#7fa5bd', '#b6cdd8'],
  cloud: '#dbe6ea',
};
const NIGHT = {
  sky: [
    [0, '#0d1536'],
    [1, '#2a3c78'],
  ],
  sea: ['#1d2a5b', '#41589c'],
  cloud: '#3a4a80',
};

const placeAt = along => {
  let rest = along;
  for (let i = 0; i < LEGS.length; i++) {
    if (rest <= LEGS[i] || i === LEGS.length - 1) {
      const share = clamp(rest / LEGS[i]);
      const [ax, ay] = STEPS[i];
      const [bx, by] = STEPS[i + 1];
      return { x: mix(ax, bx, share), y: mix(ay, by, share), flip: bx < ax, stair: ay !== by };
    }
    rest -= LEGS[i];
  }
  return null;
};

export const createClimb = (stage, onDone) => {
  const { camera, input, particles, view, walker, lines, dom, night } = stage;
  const moods = { boots: 9, bed: 9, pears: 0 };
  const tower = createTower(Math.min(2.2, view.dpr * 1.15), night);
  const colors = night ? NIGHT : DAY;
  let along = 0;
  let speed = 0;
  let time = 0;
  let top = 0;
  let flash = 0;
  let backdrop = null;
  let walked = 0;
  let done = false;

  const zoomFor = () => clamp(Math.min(view.w / 540, view.h / 560), 0.6, 1.5);

  const crown = dt => {
    const before = top;
    top += dt;
    const passed = mark => before < mark && top >= mark;
    if (passed(0.05)) dom.status(lines.melding.lampe);
    if (passed(LIT)) {
      stage.sound('ring-full');
      camera.bump(5);
      particles.burst(18, i => ({
        kind: 'star',
        x: 0,
        y: TOP - 84,
        size: 12 + Math.random() * 14,
        color: '#ffe27f',
        vx: Math.cos(i) * 260,
        vy: Math.sin(i) * 260,
        drag: 2,
        life: 0.9,
      }));
    }
    if (top > 2.3) flash = clamp((top - 2.3) / 0.7);
    if (flash >= 1 && !done) {
      done = true;
      onDone();
    }
  };

  const step = dt => {
    time += dt;
    const [sideways, upwards] = input.keys;
    const climbing = input.press || upwards < 0 || sideways > 0 || along > WHOLE - 130;
    const want = along < WHOLE && climbing ? PACE : 0;
    speed = near(speed, want, 9, dt);
    const before = along;
    along = Math.min(WHOLE, along + speed * dt);
    walked += along - before;
    if (Math.floor(along / 44) > Math.floor(before / 44)) stage.sound('step', { volume: 0.5 });
    if (along > 60) dom.hint(null);
    for (const [name, where] of MOODS) {
      if (before < where && along >= where) moods[name] = 0.001;
      if (moods[name] && moods[name] < 9) moods[name] += dt;
    }
    if (along >= WHOLE) crown(dt);
    const at = placeAt(along);
    const zoom = zoomFor() * (1 + smooth(clamp(top / 2)) * 0.25);
    camera.zoom = near(camera.zoom, zoom, 3, dt);
    camera.x = near(camera.x, at.x * 0.18, 4, dt);
    camera.y = near(camera.y, at.y - (top ? 96 : 120), 5, dt);
  };

  const drawSea = ctx => {
    const left = camera.left - 10;
    const right = left + camera.width + 20;
    const bottom = camera.top + camera.height + 10;
    const [water, foam] = colors.sea;
    for (let i = 0; i < 6; i++)
      cloud(
        ctx,
        (i % 2 ? 430 : -430) + Math.sin(time * 0.2 + i) * 30 + (i % 3) * 60,
        -160 - i * 210,
        1.1 + (i % 3) * 0.3,
        colors.cloud,
        colors.cloud,
      );
    gull(ctx, 380 + Math.sin(time * 0.4) * 60, -560 + Math.sin(time * 0.9) * 20, 1.1, time, true);
    ctx.fillStyle = water;
    ctx.fillRect(left, 60, right - left, Math.max(0, bottom - 60));
    waves(ctx, left, right, 62, time, { color: foam, gap: 120 });
    island(ctx);
    ctx.fillStyle = water;
    ctx.fillRect(left, 176, right - left, Math.max(0, bottom - 176));
    waves(ctx, left, right, 178, time, { color: foam, width: 3.4, gap: 96 });
    waves(ctx, left, right, 236, -time, { color: foam, gap: 170 });
  };

  const drawFeather = ctx => {
    const gone = clamp((top - 0.3) / 1.6);
    if (gone >= 1) return;
    feather(
      ctx,
      -4 + gone * 190,
      TOP - 70 - Math.sin(gone * 2.4) * 130,
      gone * 3 + Math.sin(time * 3) * 0.1,
    );
  };

  const pose = () => {
    if (speed > 30 && along < WHOLE) return walkFrame(walked);
    if (top > LIT) return 'jubel';
    if (top > 0.9) return 'op';
    return time % 3 < 0.13 ? 'blink' : 'staa';
  };

  const drawHero = ctx => {
    const at = placeAt(along);
    const flown = smooth(clamp((top - 0.95) / 0.75));
    const hand = at.x + (at.flip ? -34 : 34);
    walker.draw(ctx, pose(), at.x, at.y + (at.stair ? 4 : 0), { size: 0.74, flip: at.flip });
    lamp(
      ctx,
      mix(hand, 0, flown),
      mix(at.y - 34 + Math.sin(walked / 13) * 2, TOP - 72, flown) - Math.sin(flown * Math.PI) * 50,
      mix(0.72, 1.35, flown),
    );
  };

  return {
    step,
    resize: () => {
      backdrop = bake(view.w, view.h, 1, ctx => {
        sky(ctx, view.w, view.h, colors.sky);
        if (night)
          for (let i = 0; i < 50; i++)
            dot(ctx, chance(i) * view.w, chance(i + 9) * view.h * 0.7, 1, 1, '#8d9ac8');
      });
      const at = placeAt(along);
      camera.zoom = zoomFor();
      camera.x = at.x * 0.18;
      camera.y = at.y - 120;
    },
    get along() {
      return along;
    },
    draw: ctx => {
      camera.screen(ctx, view);
      ctx.drawImage(backdrop, 0, 0, view.w, view.h);
      camera.world(ctx, view, time);
      drawSea(ctx);
      tower(ctx);
      sway(ctx, moods, time, lines.skilte.stue);
      holder(ctx, top > LIT, time);
      drawFeather(ctx);
      drawHero(ctx);
      particles.draw(ctx);
      if (!flash) return;
      camera.screen(ctx, view);
      ctx.fillStyle = `rgba(255,240,190,${flash})`;
      ctx.fillRect(0, 0, view.w, view.h);
    },
  };
};
