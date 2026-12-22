import { clamp, near } from '../draw.js';
import { createFolk } from '../folk.js';
import { createBack } from './back.js';
import { createFinale } from './finale.js';
import { createGhost, createRecorder } from './ghost.js';
import { createGround } from './ground.js';
import { BRIDGE, heightAt, slopeAt, TOASTER } from './hills.js';
import { createRide } from './ride.js';
import { drawGhost, drawSled } from './sled.js';
import { curtain, trail } from './spray.js';
import { slice } from '../things.js';

export const play = async (stage, end) => {
  const { camera, particles, input, view, still, lines, dom } = stage,
    snowman = await createFolk('smoermand', view.dpr),
    ground = createGround(stage.night, lines.skilte),
    ghost = createGhost(stage.best?.ghost),
    look = { turn: 0, squash: 0, tuck: 0, lean: 0, pose: 'staa', rider: true },
    crew = { walker: stage.walker, snowman },
    pace = still ? 0.78 : 1;
  let easy = stage.easy,
    run = createRide(Math.min(3, easy)),
    record = createRecorder(),
    back = null,
    phase = 'klar',
    clock = 0,
    quiet = 0,
    spring = 0,
    pop = -1,
    cover = 0,
    finale = null,
    drip = 0,
    warned = 0,
    crossed = false,
    held = false;

  const zoomFor = () => clamp(Math.min(view.w / 640, view.h / 560), 0.42, 1.25);

  const aim = (dt, snap) => {
    const ride = run.state,
      fast = clamp((ride.speed - 380) / 500),
      high = clamp((heightAt(ride.x) - ride.y - 60) / 340),
      zoom = zoomFor() * (1 - fast * 0.1 - high * 0.14),
      wide = view.w / zoom,
      ahead = Math.min(wide * 0.24, 420),
      x = ride.x + ahead,
      floor = heightAt(ride.x + ahead * 1.2),
      y = ride.y * 0.62 + floor * 0.38 - (view.h / zoom) * (view.h > view.w ? 0.03 : 0.08);
    camera.zoom = snap ? zoom : near(camera.zoom, zoom, 2.2, dt);
    camera.x = snap ? x : ride.x + near(camera.x - ride.x, ahead, 5, dt);
    camera.y = snap ? y : near(camera.y, y, 5.5, dt);
  };

  const reset = () => {
    run = createRide(Math.min(3, easy));
    record = createRecorder();
    Object.assign(look, { turn: 0, squash: 0, tuck: 0, lean: 0 });
    pop = -1;
    crossed = false;
    quiet = warned = 0;
    phase = 'klar';
    particles.clear();
    aim(0, true);
    dom.hint('hold', lines.greb);
  };

  const fail = async () => {
    phase = 'sovs';
    stage.sound('melt', { rate: 0.7 });
    dom.hint(null);
    dom.say(lines.navn, lines.sovs, 600000);
    dom.status(lines.melding.sovs);
    stage.event('fejl', { id: 'smoer', easy });
    await dom.choose(stage.shared.igen);
    dom.quiet();
    easy++;
    phase = 'gardin';
  };

  const react = ([name, value]) => {
    const ride = run.state;
    if (name === 'fly') {
      stage.sound('fly', { rate: 0.9 + ride.speed / 1800 });
      quiet = 0;
    }
    if (name === 'good') {
      spring = 3.4;
      stage.sound('land-good', { rate: Math.min(1.8, 0.94 + value * 0.09) });
      camera.bump(3);
      particles.burst(16, () => trail(ride, 1.4));
      particles.add({
        ...{ kind: 'word', x: ride.x + 30, y: ride.y - 150, vx: ride.vx * 0.8, vy: -70, life: 1 },
        ...{ size: 40 + Math.min(4, value) * 4, color: '#ffb43f' },
        text: lines.glat[Math.min(lines.glat.length, value) - 1],
      });
    }
    if (name === 'soft' || name === 'bad') {
      spring = name === 'bad' ? 6 : 2.4;
      stage.sound(name === 'bad' ? 'land-bad' : 'step');
      particles.burst(name === 'bad' ? 14 : 6, () => trail(ride, 0.8));
    }
    if (name === 'bad') {
      camera.bump(9);
      look.pose = 'fryser';
      look.hurt = 0.6;
      if (!warned) dom.say(lines.navn, lines.skidt, 1700);
      warned = Math.max(warned, 1);
    }
    if (name === 'slice') {
      stage.sound('crumb', { rate: 1 + ride.taken * 0.05 });
      particles.burst(9, () => ({
        ...{ kind: 'star', x: value.x, y: value.y, size: 9 + Math.random() * 9, life: 0.6 },
        ...{ vx: (Math.random() - 0.3) * 420, vy: (Math.random() - 0.6) * 300, color: '#ffd27a' },
      }));
    }
  };

  const posing = (dt, hold) => {
    const ride = run.state,
      ground = Math.atan(slopeAt(ride.x)),
      flying = Math.atan2(ride.vy, ride.vx) * 0.75;
    look.turn = near(look.turn, ride.grounded ? ground : flying, ride.grounded ? 22 : 5, dt);
    spring += (-look.squash * 260 - spring * 15) * dt;
    look.squash = clamp(look.squash + spring * dt, -0.16, 0.24);
    look.tuck = near(look.tuck, hold ? 1 : 0, 14, dt);
    look.lean = near(look.lean, ride.grounded ? 0 : 0.24, 6, dt);
    look.hurt = Math.max(0, (look.hurt ?? 0) - dt);
    if (look.hurt) return;
    if (hold) look.pose = 'trak';
    else if (!ride.grounded && ride.air > 0.22) look.pose = ride.air > 0.55 ? 'jubel' : 'hop-op';
    else look.pose = stage.time % 3.1 < 0.13 ? 'blink' : 'staa';
  };

  const sliding = (dt, hold) => {
    const ride = run.state,
      before = ride.left;
    run.step(dt, hold).forEach(react);
    record.sample(ride);
    quiet += dt;
    drip += ride.melting * dt * 9;
    if (drip > 1) {
      drip = 0;
      particles.add({
        ...{ kind: 'drop', x: ride.x - 8, y: ride.y - 30, vx: ride.vx * 0.5, vy: -60, g: 900 },
        ...{ size: 4.5, life: 0.5, color: '#ffe27f' },
      });
    }
    if (ride.grounded && ride.speed > 430 && Math.random() < ride.speed / 5200)
      particles.add(trail(ride, ride.speed / 1100));
    for (const mark of [0.75, 0.5, 0.25])
      if (before > mark && ride.left <= mark) {
        stage.sound('melt', { rate: 1.3 - mark * 0.5 });
        if (mark === 0.5) {
          dom.say(lines.navn, lines.smelter, 2400);
          dom.status(lines.melding.halv);
        }
      }
    if (!crossed && ride.x > BRIDGE[0]) {
      crossed = true;
      dom.say(lines.navn, lines.bro, 1900);
    }
    if (pop < 0 && ride.x > TOASTER - 60) pop = 0;
    if (ride.time > 1.6) dom.hint(null);
    if (quiet > 25 && warned < 2) {
      warned = 2;
      dom.say(lines.navn, lines.hjælp, 4200);
    }
    if (ride.over === 'sovs') fail();
    if (ride.over === 'spring') {
      phase = 'slut';
      dom.hint(null);
      dom.quiet();
      finale = createFinale(stage, run.state, look, crew, () =>
        end({
          ...{
            done: true,
            ms: Math.round(ride.time * 1000),
            perfect: ride.left >= 0.5 && easy < 3,
          },
          ...{ cheese: ride.taken, ghost: record.text() },
        }),
      );
    }
  };

  const step = raw => {
    const dt = raw * pace,
      hold = input.press || input.keys[1] > 0,
      ride = run.state;
    clock += dt;
    held = hold;
    if (pop >= 0) pop += dt;
    if (phase === 'klar') {
      posing(dt, hold);
      if (hold && clock > 0.5) {
        phase = 'kører';
        dom.status(lines.melding.start);
      }
    } else if (phase === 'kører') {
      sliding(dt, hold);
      posing(dt, hold);
      aim(dt);
    } else if (phase === 'sovs') {
      ride.speed = near(ride.speed, 0, 2.4, dt);
      ride.x += Math.max(0, ride.speed) * dt;
      ride.y = near(ride.y, heightAt(ride.x), 14, dt);
      ride.grounded = true;
      posing(dt, false);
      look.pose = 'op';
      aim(dt);
    } else if (phase === 'gardin') {
      cover += dt * 1.6;
      if (cover >= 1) {
        reset();
        phase = 'tilbage';
      }
    } else if (phase === 'tilbage') {
      cover = Math.max(0, cover - dt * 1.6);
      if (!cover) phase = 'klar';
    } else finale.step(dt);
    stage.probe({ phase, ...ride, held, easy });
  };

  const draw = ctx => {
    const ride = run.state,
      time = clock;
    camera.frame(view);
    back(ctx, camera, ride, time);
    camera.world(ctx, view, stage.time);
    ground.water(ctx, camera.left, camera.left + camera.width, camera.top + camera.height, time);
    ground.draw(ctx, camera, time, { pop, help: quiet > 12, hold: held });
    for (const { x, y, taken } of ride.slices)
      if (!taken && Math.abs(x - camera.x) < camera.width)
        slice(ctx, x, y + Math.sin(time * 3 + x) * 5, 1.25, Math.sin(time * 2 + x) * 0.12);
    const other = phase === 'kører' && ghost?.(ride.time);
    if (other) drawGhost(ctx, other.x, other.y, other.turn);
    if (finale) finale.draw(ctx, time);
    else drawSled(ctx, ride, crew, time, look);
    particles.draw(ctx);
    if (cover > 0) {
      camera.screen(ctx, view);
      curtain(ctx, view, Math.min(1, cover));
    }
  };

  const resize = () => {
    back = createBack(view, stage.night);
    if (!finale) aim(0, true);
  };

  dom.label(lines.greb);
  stage.start({ step, draw, resize });
  dom.status(lines.melding.start);
  dom.say(lines.navn, lines.start, 5200);
  dom.hint('hold', lines.greb);
};
