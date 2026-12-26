import { clamp } from '../../../assets/js/core/numbers.js';
import { mix, near } from '../draw.js';
import { createFolk } from '../folk.js';
import { createCave } from './cave.js';
import { createChamber, goldenSix } from './chamber.js';
import { createEscape } from './escape.js';
import { createGuide } from './guide.js';
import { TALL, createHero } from './hero.js';
import { CHEESE, HEART, SCRATCH, wayFrom } from './level.js';
import { edgeGlow, horn, lantern } from './light.js';

const REST = 0.7;

const sideOf = (dx, dy) => {
  if (Math.abs(dx) > Math.abs(dy) * 1.8) return dx > 0 ? 'fra højre' : 'fra venstre';
  if (Math.abs(dy) > Math.abs(dx) * 1.8) return dy > 0 ? 'nedefra' : 'oppefra';
  return `${dy > 0 ? 'nedefra' : 'oppefra'} til ${dx > 0 ? 'højre' : 'venstre'}`;
};

export const play = async (stage, end) => {
  const { camera, particles, input, view, lines, dom, walker } = stage;
  const mouse = await createFolk('mus', view.dpr);
  const cave = createCave(view, stage.night, lines.ridset);
  const chamber = createChamber(stage.sixes, Math.min(2, view.dpr * 1.1));
  const man = createHero(stage);
  const guide = createGuide(stage, man);
  const taken = new Set();
  const pings = [];
  const light = { glow: 0, dark: 0, radius: 250, shift: 0 };
  let phase = 'search';
  let clock = 0;
  let ready = 0;
  let horns = 0;
  let sung = 0;
  let seen = false;
  let answer = -9;
  let escape = null;

  const zoomFor = () => clamp(Math.min(view.w / 540, view.h / 470), 0.56, 1.3);

  const ping = (x, y, gold, delay = 0) => {
    pings.push({ x, y, gold, at: clock + delay });
    if (pings.length > 4) pings.shift();
  };

  const blow = () => {
    if (phase !== 'search' || clock < ready || clock < 0.4) return;
    ready = clock + REST;
    man.liftHorn();
    horns++;
    ping(man.x, man.y - 20, false);
    camera.bump(4);
    stage.sound('horn');
    const dx = HEART.x - man.x;
    const dy = HEART.y - man.y;
    const away = Math.hypot(dx, dy);
    const wait = 0.35 + away / 2600;
    if (away < HEART.r || man.x < 40) return;
    ping(HEART.x, HEART.y, true, wait);
    answer = clock + wait + Math.max(0.1, away / 1500);
    sung = answer;
    dom.status(lines.melding.svar(sideOf(dx, dy)));
  };

  const collect = () => {
    CHEESE.forEach(([x, y], i) => {
      if (taken.has(i) || Math.hypot(x - man.x, y - man.y) > 66) return;
      taken.add(i);
      stage.sound('crumb', { rate: 1 + taken.size * 0.06 });
      if (taken.size % 3 === 1) dom.status(lines.melding.gemt);
      particles.burst(10, () => ({
        kind: 'star',
        x,
        y,
        size: 8 + Math.random() * 10,
        life: 0.6,
        color: '#ffd27a',
        vx: (Math.random() - 0.5) * 320,
        vy: (Math.random() - 0.5) * 320,
        over: true,
      }));
    });
    if (!seen && Math.hypot(SCRATCH[0] - man.x, SCRATCH[1] - man.y) < 130) {
      seen = true;
      dom.status(lines.melding.ridset);
    }
  };

  const enterHeart = () => {
    phase = 'heart';
    dom.hint(null);
    dom.say(null, lines.hjerte, 4200);
    dom.status(lines.melding.hjerte);
  };

  const finish = () =>
    end({
      done: true,
      ms: Math.round(clock * 1000),
      perfect: taken.size === 6,
      cheese: taken.size,
    });

  const steps = {
    search(dt) {
      const away = cave.heartAway(man.x, man.y);
      man.walk(dt, clock);
      guide.step(dt);
      collect();
      if (sung && clock > sung) {
        sung = 0;
        stage.sound('six', { rate: 0.6, volume: 0.5 });
      }
      if (away < HEART.r - 40) enterHeart();
      else if (horns) dom.hint(null);
      else if (man.walked > 90) dom.hint(clock > 6 ? 'hold' : null, lines.tud);
    },
    heart(dt) {
      man.walk(dt, clock);
      if (cave.heartAway(man.x, man.y) >= 78) return;
      phase = 'leave';
      escape = createEscape(stage, man, mouse, finish);
    },
    leave(dt) {
      escape.step(dt);
      light.glow = near(light.glow, 1.05, 2.2, dt);
    },
  };

  const follow = (dt, inside, room) => {
    light.dark = near(light.dark, inside, 6, dt);
    light.radius = near(light.radius, 236 + room * 236 + Math.sin(clock * 7) * 3, 4, dt);
    light.shift = near(light.shift, room, 5, dt);
    const zoom = zoomFor();
    const lift = view.h > view.w ? 0.05 : 0;
    camera.zoom = near(camera.zoom, zoom, 3, dt);
    camera.x = near(camera.x, man.x + man.vx * 0.34 + (man.x < 0 ? 90 : 0), 5, dt);
    camera.y = near(camera.y, man.y + man.vy * 0.3 - (view.h / zoom) * lift, 5, dt);
  };

  const lightEscape = dt => {
    const holding = escape.phase === 'take';
    light.dark = escape.dark;
    light.shift = near(light.shift, holding ? 1 : 0, 4, dt);
    light.radius = near(light.radius, holding ? 472 : 700, 3, dt);
  };

  const step = dt => {
    clock += dt;
    const inside = clamp((man.x + 20) / 330);
    const room = clamp((HEART.r + 260 - cave.heartAway(man.x, man.y)) / 330);
    steps[phase](dt);
    if (escape) lightEscape(dt);
    else follow(dt, inside, room);
    stage.probe({
      phase: escape?.phase ?? phase,
      x: man.x,
      y: man.y,
      t: clock,
      taken: taken.size,
      lost: guide.lost,
      way: phase === 'search' ? wayFrom(man.x, man.y) : null,
    });
  };

  const drawMan = ctx => {
    lantern(ctx, man, clock);
    walker.draw(ctx, man.pose, man.x, man.y + TALL, { size: 0.7, flip: man.flip, turn: man.turn });
    if (man.horn) horn(ctx, man, man.horn);
  };

  const draw = ctx => {
    const { glow, dark, radius, shift } = light;
    const reach = radius * 0.8;
    cave.draw(ctx, camera, clock, escape?.open);
    if (cave.heartAway(camera.x, camera.y) < camera.width + HEART.r) {
      chamber(ctx, glow, escape ? 1 : 0);
      if (!escape) goldenSix(ctx, HEART.x, HEART.y + Math.sin(clock * 2) * 4, 1.05, clock);
    }
    mouse(ctx, -108, 1828, { size: 0.52, flip: true, sy: 1 + Math.sin(clock * 3) * 0.015 });
    if (!escape) drawMan(ctx);
    particles.draw(ctx, part => !part.over);
    const centre = { x: mix(man.x, HEART.x, shift), y: mix(man.y - 10, HEART.y, shift) };
    cave.dark(ctx, camera, centre, radius, dark);
    cave.rings(ctx, pings, clock);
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
    if (phase === 'search') edgeGlow(ctx, view, camera, clock - answer);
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
