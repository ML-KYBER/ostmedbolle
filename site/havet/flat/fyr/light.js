import { clamp } from '../../../assets/js/core/numbers.js';
import { smooth } from '../../../assets/js/core/easing.js';
import { TAU, near } from '../draw.js';
import { createView } from './view.js';
import { GLIMPSES } from './shapes.js';
import { ROCK, createShips } from './ships.js';

const REACH = 1190;
const HALF = 74;
const STIFF = 27;
const DAMP = 5.4;

export const createLight = (stage, onDone) => {
  const { input, particles, view, still, lines, dom, camera } = stage;
  const fleet = createShips(stage);
  const seen = new Map();
  const state = { x: -60, v: 0, goal: -60, half: HALF + stage.easy * 14, clear: 0, time: 0 };
  let light = 0;
  let quiet = 0;
  let calls = 0;
  let nudged = 0;
  let ending = 0;
  let done = false;
  let turning = 0;
  let turned = 0;

  const scene = createView(stage, state, fleet.ships, seen);
  input.takeDrag();

  const hit = ship => {
    if (ship.kind === 1 && Math.abs(ship.x - ROCK.x) < 84) return false;
    const { sx, sy, zoom } = scene.spot(ship.x, ship.y);
    const beam = scene.beamAt(sy);
    return Math.abs(sx - beam.x) < beam.half * 0.92 + 14 * zoom;
  };

  const found = ship => {
    quiet = calls = nudged = 0;
    const count = 3 - fleet.left();
    stage.sound('ring-full', { rate: 1 + count * 0.08 });
    stage.sound('toot', { rate: 1.3, delay: 0.25 });
    camera.bump(4);
    dom.status(lines.melding.fundet(count));
    particles.burst(16, i => ({
      kind: 'star',
      x: ship.x,
      y: ship.y - 50,
      size: 12 + Math.random() * 12,
      life: 0.9,
      vx: Math.cos((i / 16) * TAU) * 230,
      vy: Math.sin((i / 16) * TAU) * 230,
      drag: 2.4,
      color: '#ffe27f',
    }));
  };

  const sparkle = shape => {
    seen.set(shape.id, 0);
    stage.event('glimt', shape.id);
    stage.sound('six', { rate: 1.5, volume: 0.35 });
    particles.burst(9, () => ({
      kind: 'star',
      x: shape.x + (Math.random() - 0.5) * 260,
      y: -30 - Math.random() * 170,
      size: 9 + Math.random() * 13,
      life: 0.7 + Math.random() * 0.8,
      vy: -18,
      color: '#fff9ee',
    }));
  };

  const glimpse = dt => {
    for (const shape of GLIMPSES) {
      if (seen.has(shape.id) || Math.abs(state.v) >= 1500) continue;
      const { sx, sy } = scene.spot(shape.x, shape.y - 60);
      const beam = scene.beamAt(sy);
      if (Math.abs(sx - beam.x) < beam.half * 0.8) sparkle(shape);
    }
    seen.forEach((age, id) => seen.set(id, age + dt));
  };

  const steer = dt => {
    const drag = input.takeDrag() / scene.zoom;
    const [push] = input.keys;
    if (turning && !push) state.goal = state.x + state.v * 0.16;
    turning = push;
    state.goal = clamp(state.goal + drag * 1.3 + push * 620 * dt, -REACH, REACH);
    turned += Math.abs(drag) + Math.abs(push) * 620 * dt;
    if (turned > 140) dom.hint(null);
    const force = (state.goal - state.x) * STIFF - state.v * DAMP * (still ? 1.7 : 1);
    state.v += force * dt;
    state.x += state.v * dt;
  };

  const help = dt => {
    quiet += dt;
    const lost = fleet.lost();
    if (!lost.length) return;
    const closest = lost.reduce((a, b) =>
      Math.abs(a.x - state.x) < Math.abs(b.x - state.x) ? a : b,
    );
    if (lost.some(ship => ship.seen > 0.6)) quiet = Math.min(quiet, 9);
    if (quiet > 12 && quiet - nudged > 3) {
      nudged = quiet;
      fleet.toot(closest);
      closest.loud = 3;
    }
    if (quiet > 25 * (calls + 1)) {
      calls++;
      dom.say(null, lines.tud(closest.x > state.x ? 'til højre' : 'til venstre'), 4200);
    }
  };

  const close = dt => {
    const before = ending;
    ending += dt;
    if (before < 0.1 && ending >= 0.1) {
      dom.quiet();
      dom.status(lines.melding.slut);
    }
    const angle = ending * 1.25;
    state.v = 0;
    state.x = near(state.x, Math.sin(angle - 0.4) * REACH, clamp(ending * 3, 0.5, 8), dt);
    state.goal = state.x;
    state.clear = smooth(clamp((ending - 1.2) / 1.5));
    if (before < 1.6 && ending >= 1.6) {
      stage.sound('win');
      particles.burst(26, () => ({
        kind: 'star',
        x: scene.center + (Math.random() - 0.5) * (view.w / scene.zoom),
        y: -60 - Math.random() * 320,
        size: 10 + Math.random() * 16,
        vy: -14,
        life: 1 + Math.random() * 1.4,
        color: '#ffe27f',
      }));
    }
    if (ending > 5.8 && !done) {
      done = true;
      onDone(light);
    }
  };

  return {
    step: dt => {
      state.time += dt;
      if (fleet.left()) light += dt;
      fleet.step(dt, hit, found);
      if (fleet.ships.every(ship => ship.state === 'hjemme')) close(dt);
      else {
        steer(dt);
        help(dt);
      }
      glimpse(dt);
      state.ending = ending;
      scene.step(dt);
    },
    resize: () => scene.resize(),
    draw: ctx => scene.draw(ctx),
    get state() {
      return {
        beam: state.x,
        light,
        ending,
        quiet,
        zoom: scene.zoom,
        seen: seen.size,
        ships: fleet.ships.map(({ x, state: how, ring, seen: lit }) => ({
          x,
          how,
          ring,
          near: lit,
        })),
      };
    },
  };
};
