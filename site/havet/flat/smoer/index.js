import { clamp } from '../../../assets/js/core/numbers.js';
import { near } from '../draw.js';
import { createFolk } from '../folk.js';
import { createBack } from './back.js';
import { createEvents } from './events.js';
import { createFinale } from './finale.js';
import { createGhost, createRecorder } from './ghost.js';
import { createGround } from './ground.js';
import { TOASTER, heightAt } from './hills.js';
import { createPose } from './pose.js';
import { createRide } from './ride.js';
import { drawGhost, drawSled } from './sled.js';
import { curtain } from './spray.js';
import { slice } from '../things.js';

export const play = async (stage, end) => {
  const { camera, particles, input, view, still, lines, dom } = stage,
    snowman = await createFolk('smoermand', view.dpr),
    ground = createGround(stage.night, lines.skilte),
    ghost = createGhost(stage.best?.ghost),
    pose = createPose(stage),
    { look } = pose,
    events = createEvents(stage, pose),
    crew = { walker: stage.walker, snowman },
    pace = still ? 0.78 : 1;
  let easy = stage.easy,
    run = createRide(Math.min(3, easy)),
    record = createRecorder(),
    back = null,
    phase = 'klar',
    clock = 0,
    pop = -1,
    cover = 0,
    finale = null,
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
    pose.reset();
    pop = -1;
    events.reset();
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

  const takeOff = ride => {
    phase = 'slut';
    dom.hint(null);
    dom.quiet();
    finale = createFinale(stage, ride, look, crew, () =>
      end({
        done: true,
        ms: Math.round(ride.time * 1000),
        perfect: ride.left >= 0.5 && easy < 3,
        cheese: ride.taken,
        ghost: record.text(),
      }),
    );
  };

  const slide = (dt, hold) => {
    const ride = run.state,
      before = ride.left;
    events.react(ride, run.step(dt, hold));
    record.sample(ride);
    events.follow(dt, ride, before);
    if (pop < 0 && ride.x > TOASTER - 60) pop = 0;
    if (ride.over === 'sovs') fail();
    if (ride.over === 'spring') takeOff(ride);
  };

  const steps = {
    klar(dt) {
      pose.step(dt, run.state, held);
      if (!held || clock <= 0.5) return;
      phase = 'kører';
      dom.status(lines.melding.start);
    },
    kører(dt) {
      slide(dt, held);
      pose.step(dt, run.state, held);
      aim(dt);
    },
    sovs(dt) {
      const ride = run.state;
      ride.speed = near(ride.speed, 0, 2.4, dt);
      ride.x += Math.max(0, ride.speed) * dt;
      ride.y = near(ride.y, heightAt(ride.x), 14, dt);
      ride.grounded = true;
      pose.step(dt, ride, false);
      look.pose = 'op';
      aim(dt);
    },
    gardin(dt) {
      cover += dt * 1.6;
      if (cover < 1) return;
      reset();
      phase = 'tilbage';
    },
    tilbage(dt) {
      cover = Math.max(0, cover - dt * 1.6);
      if (!cover) phase = 'klar';
    },
    slut: dt => finale.step(dt),
  };

  const step = raw => {
    const dt = raw * pace;
    held = input.press || input.keys[1] > 0;
    clock += dt;
    if (pop >= 0) pop += dt;
    steps[phase](dt);
    stage.probe({ phase, ...run.state, held, easy });
  };

  const draw = ctx => {
    const ride = run.state,
      time = clock;
    camera.frame(view);
    back(ctx, camera, ride, time);
    camera.world(ctx, view, stage.time);
    ground.water(ctx, camera.left, camera.left + camera.width, camera.top + camera.height, time);
    ground.draw(ctx, camera, time, { pop, help: events.quiet > 12, hold: held });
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
