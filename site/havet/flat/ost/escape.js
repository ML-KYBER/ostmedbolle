import { clamp } from '../../../assets/js/core/numbers.js';
import { smooth } from '../../../assets/js/core/easing.js';
import { mix, near, paint } from '../draw.js';
import { FLOOR, HEART, SLIDE } from './level.js';
import { goldenSix } from './chamber.js';

const LAND = 3400;
const TAKE = 2.6;
const FLIGHT = 0.95;

const spline = points => {
  const fine = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[i];
    const c = points[i + 1];
    const d = points[Math.min(points.length - 1, i + 2)];
    for (let k = 0; k < 14; k++) {
      const t = k / 14;
      const curve = axis =>
        0.5 *
        (2 * b[axis] +
          (c[axis] - a[axis]) * t +
          (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t +
          (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t * t * t);
      fine.push([curve(0), curve(1)]);
    }
  }
  fine.push(points.at(-1));
  return fine;
};

const door = (ctx, x) => {
  paint(
    ctx,
    `M${x} ${FLOOR}V${FLOOR - 62}Q${x + 2} ${FLOOR - 88} ${x + 28} ${FLOOR - 88}T${x + 56} ${FLOOR - 62}V${FLOOR}Z`,
    '#a86a3c',
    3,
  );
  paint(
    ctx,
    `M${x + 19} ${FLOOR - 4}V${FLOOR - 84}M${x + 38} ${FLOOR - 4}V${FLOOR - 84}`,
    null,
    2,
    '#8a5a3a',
  );
  paint(ctx, `M${x + 44} ${FLOOR - 38}h.1`, null, 7, '#ffd84a');
};

export const createEscape = (stage, man, mouse, done) => {
  const { camera, particles, walker, view, still, lines, dom } = stage;
  const track = spline(SLIDE);
  let phase = 'tager';
  let age = 0;
  let along = 0;
  let speed = 180;
  let spin = 0;
  let fade = 0;
  let from = [0, 0];
  let size = 0;
  let squash = 0;
  let spring = 0;
  let finished = false;
  const start = [man.x, man.y];

  stage.sound('six');
  dom.quiet();
  camera.bump(3);

  const outside = () => {
    phase = 'ude';
    age = 0;
    man.x = LAND;
    man.y = FLOOR - 42;
    spring = 7;
    camera.bump(8);
    stage.sound('win');
    dom.status(lines.melding.slut);
    particles.burst(24, () => ({
      kind: 'star',
      x: LAND + (Math.random() - 0.5) * 220,
      y: FLOOR - 160 - Math.random() * 120,
      size: 10 + Math.random() * 12,
      life: 0.8 + Math.random(),
      vy: -40,
      color: '#ffd84a',
      over: true,
    }));
  };

  const leap = () => {
    phase = 'luft';
    age = 0;
    from = [...track.at(-1)];
    stage.sound('fly', { rate: 1.2 });
    camera.bump(10);
    particles.burst(18, () => ({
      kind: 'crumb',
      x: from[0],
      y: from[1],
      size: 7 + Math.random() * 9,
      spin: 8,
      over: true,
      vx: Math.random() * 380,
      vy: -Math.random() * 380,
      g: 900,
      life: 1.1,
      color: '#ffb43f',
    }));
  };

  const slide = dt => {
    speed = Math.min(980, speed + 620 * dt);
    if (along < track.length - 1) {
      const [ax, ay] = track[Math.floor(along)];
      const [bx, by] = track[Math.floor(along) + 1];
      along += (speed * dt) / (Math.hypot(bx - ax, by - ay) || 1);
    }
    if (along >= track.length - 1) {
      leap();
      return;
    }
    const i = Math.floor(along);
    const share = along - i;
    man.x = mix(track[i][0], track[i + 1][0], share);
    man.y = mix(track[i][1], track[i + 1][1], share);
    spin += (speed / 46) * dt;
    if (Math.random() < 0.5)
      particles.add({
        kind: 'crumb',
        x: man.x - 20,
        y: man.y + 24,
        size: 6,
        vx: -120,
        vy: -120,
        g: 700,
        life: 0.5,
        spin: 6,
        color: '#ffd27a',
        over: true,
      });
  };

  const holdUp = dt => {
    size = near(size, 1, 5, dt);
    const share = smooth(clamp(age / 0.6));
    man.x = mix(start[0], HEART.x, share);
    man.y = mix(start[1], HEART.y + 30, share);
    if (age > 1.7) camera.bump(5);
    if (age > TAKE - 0.7) escape.open = true;
    if (age <= TAKE) return;
    phase = still ? 'mørkt' : 'rutsjer';
    age = 0;
    stage.sound('fly', { rate: 0.8 });
  };

  const goDark = () => {
    fade = clamp(age / 0.7);
    if (fade >= 1) outside();
  };

  const fly = dt => {
    const share = clamp(age / FLIGHT);
    man.x = mix(from[0], LAND, share);
    man.y = mix(from[1], FLOOR - 42, share * share) - Math.sin(share * Math.PI) * 150;
    spin += 9 * dt * (1 - share * 0.6);
    if (share >= 1) outside();
  };

  const celebrate = dt => {
    escape.dark = near(escape.dark, 0, 4, dt);
    fade = Math.max(0, fade - dt * 1.5);
    if (age > 0.7 && age - dt <= 0.7) dom.say(lines.navn, lines.slut, 3600);
    if (age <= 4.6 || finished) return;
    finished = true;
    done();
  };

  const steps = { tager: holdUp, rutsjer: slide, mørkt: goDark, luft: fly, ude: celebrate };

  const follow = dt => {
    const sliding = phase === 'rutsjer';
    const out = phase === 'ude';
    const room = Math.min(view.w / 660, view.h / 520);
    camera.zoom = near(camera.zoom, clamp(sliding ? room * 0.94 : room, 0.5, 1.25), 2.4, dt);
    const x = out ? LAND - 30 : man.x + (sliding ? 70 : 0);
    const y = out ? FLOOR - 40 - (view.h / camera.zoom) * 0.17 : man.y;
    const jump = out && fade > 0.95;
    camera.x = jump ? x : near(camera.x, x, 7, dt);
    camera.y = jump ? y : near(camera.y, y, 7, dt);
  };

  const step = dt => {
    age += dt;
    spring += (-squash * 260 - spring * 14) * dt;
    squash = clamp(squash + spring * dt, -0.2, 0.28);
    steps[phase](dt);
    follow(dt);
  };

  const escape = {
    step,
    dark: 1,
    open: false,
    get phase() {
      return phase;
    },
    draw: (ctx, time) => {
      const rolling = phase === 'rutsjer' || phase === 'luft';
      if (phase === 'ude' || phase === 'luft') {
        door(ctx, 3178);
        mouse(ctx, 3278, FLOOR + 2, {
          size: 0.52,
          flip: false,
          sy: 1 + Math.sin(time * 3) * 0.015,
        });
      }
      if (rolling) walker.draw(ctx, 'kugle', man.x, man.y + 42, { size: 0.7, roll: spin });
      else {
        const hop = phase === 'ude' && age < 3 ? Math.abs(Math.sin(age * 5)) * 16 : 0;
        walker.draw(ctx, 'jubel', man.x, man.y + 42 - hop, {
          size: 0.7,
          sx: 1 + squash * 0.6,
          sy: 1 - squash,
        });
        const high = phase === 'tager' ? mix(20, 106, smooth(clamp(age / 0.9))) : 106 + hop;
        goldenSix(
          ctx,
          man.x,
          man.y - high,
          mix(1.05, 0.72, clamp(age / 0.9)) * (0.4 + size * 0.6),
          time,
        );
        if (Math.random() < 0.12)
          particles.add({
            kind: 'star',
            x: man.x + (Math.random() - 0.5) * 120,
            y: man.y - high,
            over: true,
            size: 6 + Math.random() * 8,
            life: 0.6,
            vy: -30,
            color: '#fff6c8',
          });
      }
    },
    over: ctx => {
      if (!fade) return;
      ctx.fillStyle = `rgba(28,16,32,${fade})`;
      ctx.fillRect(0, 0, view.w, view.h);
    },
  };
  return escape;
};
