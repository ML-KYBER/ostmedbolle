import { clamp, mix, near } from '../draw.js';
import { createFolk } from '../folk.js';
import { walkFrame } from '../walker.js';
import { createCave } from './cave.js';
import { createChamber, goldenSix } from './chamber.js';
import { createEscape } from './escape.js';
import { CHEESE, HEART, SCRATCH, START, keepInside, openingNear, wayFrom } from './level.js';
import { edgeGlow, horn, lantern } from './light.js';

const PACE = 224;
const REST = 0.7;
const TALL = 42;

const sideOf = (dx, dy) => {
  if (Math.abs(dx) > Math.abs(dy) * 1.8) return dx > 0 ? 'fra højre' : 'fra venstre';
  if (Math.abs(dy) > Math.abs(dx) * 1.8) return dy > 0 ? 'nedefra' : 'oppefra';
  return `${dy > 0 ? 'nedefra' : 'oppefra'} til ${dx > 0 ? 'højre' : 'venstre'}`;
};

export const play = async (stage, end) => {
  const { camera, particles, input, view, still, lines, dom, walker } = stage,
    mouse = await createFolk('mus', view.dpr),
    cave = createCave(view, stage.night, lines.ridset),
    chamber = createChamber(stage.sixes, Math.min(2, view.dpr * 1.1)),
    man = { x: START[0], y: START[1], vx: 0, vy: 0, walked: 0, flip: false, pose: 'staa', turn: 0 },
    taken = new Set(),
    pings = [];
  const soon = 12 - Math.min(3, stage.easy) * 3;
  let phase = 'leder',
    clock = 0,
    ready = 0,
    pose = 0,
    best = Infinity,
    lost = 0,
    calls = 0,
    horns = 0,
    glow = 0,
    dark = 0,
    radius = 250,
    shift = 0,
    crumb = 0,
    sung = 0,
    seen = false,
    answer = -9,
    escape = null;

  const zoomFor = () => clamp(Math.min(view.w / 540, view.h / 470), 0.56, 1.3);

  const ping = (x, y, gold, delay = 0) => {
    pings.push({ x, y, gold, at: clock + delay });
    if (pings.length > 4) pings.shift();
  };

  const blow = () => {
    if (phase !== 'leder' || clock < ready || clock < 0.4) return;
    ready = clock + REST;
    pose = 0.45;
    horns++;
    ping(man.x, man.y - 20, false);
    camera.bump(4);
    stage.sound('horn');
    const dx = HEART.x - man.x,
      dy = HEART.y - man.y,
      away = Math.hypot(dx, dy),
      wait = 0.35 + away / 2600;
    if (away < HEART.r || man.x < 40) return;
    ping(HEART.x, HEART.y, true, wait);
    answer = clock + wait + Math.max(0.1, away / 1500);
    sung = answer;
    dom.status(lines.melding.svar(sideOf(dx, dy)));
  };

  const walk = dt => {
    const [sx, sy] = input.stick,
      pace = PACE * (still ? 0.92 : 1);
    man.vx = near(man.vx, sx * pace, 11, dt);
    man.vy = near(man.vy, sy * pace, 11, dt);
    const before = [man.x, man.y];
    let blocked = false;
    [man.x, man.y, blocked] = keepInside(man.x + man.vx * dt, man.y + man.vy * dt);
    const opening = blocked && (sx || sy) ? openingNear(man.x, man.y, sx, sy) : null;
    if (opening) {
      const help = pace * 0.7 * dt;
      [man.x, man.y] = keepInside(man.x + opening.dx * help, man.y + opening.dy * help);
    }
    const moved = Math.hypot(man.x - before[0], man.y - before[1]),
      speed = moved / dt;
    if (Math.floor((man.walked + moved) / 46) > Math.floor(man.walked / 46)) {
      stage.sound('step', { volume: 0.4 });
      if (man.x > 60)
        particles.add({
          ...{ kind: 'crumb', x: man.x, y: man.y + TALL, vx: -man.vx * 0.2, vy: -50, g: 420 },
          ...{ size: 5, life: 0.4, spin: 6, color: '#ffd27a' },
        });
    }
    man.walked += moved;
    if (Math.abs(man.vx) > 18) man.flip = man.vx < 0;
    man.turn = near(man.turn, clamp(man.vx / 1500 + (man.flip ? -1 : 1) * (man.vy / 900)), 9, dt);
    pose = Math.max(0, pose - dt);
    if (pose) man.pose = 'op';
    else if (speed > 26) man.pose = walkFrame(man.walked);
    else man.pose = clock % 3.4 < 0.13 ? 'blink' : 'staa';
  };

  const help = dt => {
    const way = wayFrom(man.x, man.y);
    if (way.left < best - 30) {
      best = way.left;
      lost = lost > soon ? soon - 3 : 0;
      calls = 0;
    } else lost += dt;
    if (man.x > 60 && lost > soon) {
      crumb += dt * 11;
      while (crumb > 1) {
        crumb--;
        const dx = way.next[0] - man.x,
          dy = way.next[1] - man.y,
          far = Math.max(1, Math.hypot(dx, dy)),
          off = (Math.random() - 0.5) * 80;
        particles.add({
          ...{
            kind: 'crumb',
            x: man.x - (dy / far) * off,
            y: man.y + (dx / far) * off,
            over: true,
          },
          ...{ vx: (dx / far) * 190, vy: (dy / far) * 190, size: 5 + Math.random() * 5 },
          ...{ life: 1.3, spin: 5, color: '#ffd27a' },
        });
      }
    }
    if (lost > 25 * (calls + 1)) {
      calls++;
      dom.say(lines.navn, calls % 2 ? lines.krummer : lines.kalder, 4200);
    }
  };

  const collect = () => {
    CHEESE.forEach(([x, y], i) => {
      if (taken.has(i) || Math.hypot(x - man.x, y - man.y) > 66) return;
      taken.add(i);
      stage.sound('crumb', { rate: 1 + taken.size * 0.06 });
      if (taken.size % 3 === 1) dom.status(lines.melding.gemt);
      particles.burst(10, () => ({
        ...{ kind: 'star', x, y, size: 8 + Math.random() * 10, life: 0.6, color: '#ffd27a' },
        ...{ vx: (Math.random() - 0.5) * 320, vy: (Math.random() - 0.5) * 320, over: true },
      }));
    });
    if (!seen && Math.hypot(SCRATCH[0] - man.x, SCRATCH[1] - man.y) < 130) {
      seen = true;
      dom.status(lines.melding.ridset);
    }
  };

  const step = dt => {
    clock += dt;
    const away = cave.heartAway(man.x, man.y),
      inside = clamp((man.x + 20) / 330);
    if (phase === 'leder') {
      walk(dt);
      help(dt);
      collect();
      if (sung && clock > sung) {
        sung = 0;
        stage.sound('six', { rate: 0.6, volume: 0.5 });
      }
      if (away < HEART.r - 40) {
        phase = 'hjerte';
        dom.hint(null);
        dom.say(null, lines.hjerte, 4200);
        dom.status(lines.melding.hjerte);
      } else if (horns) dom.hint(null);
      else if (man.walked > 90) dom.hint(clock > 6 ? 'hold' : null, lines.tud);
    } else if (phase === 'hjerte') {
      walk(dt);
      if (cave.heartAway(man.x, man.y) < 78) {
        phase = 'flugt';
        escape = createEscape(stage, man, mouse, () =>
          end({
            done: true,
            ms: Math.round(clock * 1000),
            perfect: taken.size === 6,
            cheese: taken.size,
          }),
        );
      }
    } else {
      escape.step(dt);
      glow = near(glow, 1.05, 2.2, dt);
    }
    const room = clamp((HEART.r + 260 - away) / 330);
    if (!escape) {
      dark = near(dark, inside, 6, dt);
      radius = near(radius, 236 + room * 236 + Math.sin(clock * 7) * 3, 4, dt);
      shift = near(shift, room, 5, dt);
      const zoom = zoomFor(),
        lift = view.h > view.w ? 0.05 : 0;
      camera.zoom = near(camera.zoom, zoom, 3, dt);
      camera.x = near(camera.x, man.x + man.vx * 0.34 + (man.x < 0 ? 90 : 0), 5, dt);
      camera.y = near(camera.y, man.y + man.vy * 0.3 - (view.h / zoom) * lift, 5, dt);
    } else {
      dark = escape.dark;
      shift = near(shift, escape.phase === 'tager' ? 1 : 0, 4, dt);
      radius = near(radius, escape.phase === 'tager' ? 472 : 700, 3, dt);
    }
    stage.probe({
      ...{ phase: escape?.phase ?? phase, x: man.x, y: man.y, t: clock, taken: taken.size, lost },
      way: phase === 'leder' ? wayFrom(man.x, man.y) : null,
    });
  };

  const draw = ctx => {
    cave.draw(ctx, camera, clock, escape?.open);
    const away = cave.heartAway(camera.x, camera.y),
      seenHeart = away < camera.width + HEART.r;
    if (seenHeart) chamber(ctx, glow, escape ? 1 : 0);
    if (seenHeart && !escape)
      goldenSix(ctx, HEART.x, HEART.y + Math.sin(clock * 2) * 4, 1.05, clock);
    mouse(ctx, -108, 1828, {
      ...{ size: 0.52, flip: true, sy: 1 + Math.sin(clock * 3) * 0.015 },
    });
    if (!escape) lantern(ctx, man, clock);
    if (!escape)
      walker.draw(ctx, man.pose, man.x, man.y + TALL, {
        size: 0.7,
        flip: man.flip,
        turn: man.turn,
      });
    if (!escape && pose) horn(ctx, man, pose);
    particles.draw(ctx, part => !part.over);
    cave.dark(
      ...[ctx, camera, mix(man.x, HEART.x, shift), mix(man.y - 10, HEART.y, shift), radius, dark],
    );
    cave.rings(ctx, pings, clock);
    const reach = radius * 0.8;
    cave.treasure(
      ctx,
      taken,
      pings,
      (x, y) => (Math.hypot(x - man.x, y - man.y) < reach ? 1 : 0),
      clock,
    );
    escape?.draw(ctx, clock);
    particles.draw(ctx, part => part.over);
    camera.screen(ctx, view);
    if (phase === 'leder') edgeGlow(ctx, view, camera, clock - answer);
    escape?.over(ctx);
  };

  const resize = () => {
    cave.resize();
    camera.zoom = zoomFor();
    if (escape) return;
    camera.x = man.x + 90;
    camera.y = man.y - (view.h > view.w ? (view.h / camera.zoom) * 0.04 : 0);
  };

  input.onTap(blow);
  dom.label(lines.greb);
  stage.start({ step, draw, resize });
  dom.status(lines.melding.start);
  dom.say(lines.navn, lines.start, 5200);
  dom.hint('gå', lines.greb);
};
