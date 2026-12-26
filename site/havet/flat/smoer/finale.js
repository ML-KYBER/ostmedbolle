import { clamp } from '../../../assets/js/core/numbers.js';
import { smooth } from '../../../assets/js/core/easing.js';
import { mix, near } from '../draw.js';
import { boat } from '../things.js';
import { BOAT, SEA } from './hills.js';
import { drawSled } from './sled.js';

const DECK = 46;
const SIZE = 1.4;

export const createFinale = (stage, ride, look, crew, done) => {
  const { camera, particles, view, still, lines, dom } = stage;
  const from = { x: ride.x, y: ride.y };
  const goal = { x: BOAT, y: SEA - DECK * SIZE };
  const flight = 2.1;
  const fast = clamp(ride.speed / 900, 0.35, 1);
  const high = 170 + fast * 210;
  let flown = 0;
  let landed = 0;
  let dip = 0;
  let dipping = 0;
  let spin = 0;
  let ended = false;

  stage.sound('fly', { rate: 1.3 });

  const splash = () => {
    landed = 0.0001;
    dipping = 190;
    stage.sound('land-good', { rate: 1.6 });
    camera.bump(12);
    for (const side of [-1, 1])
      particles.burst(20, () => ({
        x: BOAT + side * (150 + Math.random() * 60),
        y: SEA,
        g: 900,
        kind: 'drop',
        vx: side * (60 + Math.random() * 260),
        vy: -240 - Math.random() * 420,
        size: 5 + Math.random() * 7,
        life: 1.1,
        color: stage.night ? '#74f2df' : '#a8def8',
      }));
    dom.status(lines.melding.slut);
  };

  const fly = dt => {
    const share = Math.min(1, flown);
    ride.x = mix(from.x, goal.x, share);
    ride.y =
      mix(from.y, goal.y, share * share) - Math.sin(share * Math.PI) * high * (1 - share * 0.35);
    spin = still || fast < 0.6 ? 0 : smooth(clamp((share - 0.2) / 0.6)) * -Math.PI * 2;
    look.turn = near(look.turn, share < 0.6 ? -0.3 : 0, 5, dt);
    look.tuck = near(look.tuck, 0, 8, dt);
    look.pose = 'jubel';
    ride.melting = 0;
    if (share >= 1) splash();
  };

  const cheer = () => {
    stage.sound('win');
    dom.say(lines.navn, ride.left >= 0.5 ? lines.slut[0] : lines.slut[1], 3400);
    particles.burst(22, () => ({
      kind: 'star',
      x: BOAT + (Math.random() - 0.5) * 380,
      y: SEA - 170 - Math.random() * 200,
      size: 12 + Math.random() * 12,
      vy: -30,
      life: 1 + Math.random(),
      color: '#ffb43f',
    }));
  };

  const rest = dt => {
    landed += dt;
    dipping += (-dip * 60 - dipping * 3.4) * dt;
    dip += dipping * dt;
    look.turn = near(look.turn, 0, 8, dt);
    look.squash = clamp(dip * 0.006, -0.12, 0.2);
    look.pose = landed % 0.9 < 0.5 ? 'jubel' : 'staa';
    if (landed > 0.7 && landed - dt <= 0.7) cheer();
    if (landed <= 4.2 || ended) return;
    ended = true;
    done();
  };

  const follow = (dt, wide) => {
    const zoom = clamp(Math.min(view.w / 620, view.h / 640), 0.42, 1.25);
    camera.zoom = near(camera.zoom, zoom, 1.6, dt);
    camera.x = near(camera.x, landed ? BOAT - 20 : ride.x + wide * 0.1, landed ? 2.4 : 6, dt);
    camera.y = near(camera.y, landed ? SEA - 130 : ride.y * 0.6 + SEA * 0.4 - 70, 4, dt);
  };

  const step = dt => {
    const slow = still || landed ? 1 : 1 - 0.55 * Math.sin(clamp((flown - 0.25) / 0.6) * Math.PI);
    flown += (dt / flight) * slow;
    const wide = view.w / camera.zoom;
    if (landed) rest(dt);
    else fly(dt);
    follow(dt, wide);
  };

  return {
    step,
    draw: (ctx, time) => {
      const roll = Math.sin(time * 1.4) * 0.025 + dip * 0.0006;
      const y = SEA - 22 + dip + Math.sin(time * 1.8) * 4;
      const sled = () =>
        drawSled(ctx, { ...ride, x: 0, y: 0 }, crew, time, { ...look, turn: look.turn + spin });
      boat(ctx, BOAT, y, { turn: roll, size: SIZE }, () => {
        if (!landed) return;
        ctx.save();
        ctx.translate(-10, -DECK + 6);
        ctx.scale(1 / SIZE, 1 / SIZE);
        sled();
        ctx.restore();
      });
      if (landed) return;
      ctx.save();
      ctx.translate(ride.x, ride.y);
      sled();
      ctx.restore();
    },
  };
};
