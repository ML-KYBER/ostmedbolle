import { createHatFlight } from '../walker/hat-flight.js';
import { REACH, courseOf } from './ride-course.js';
import { createHud } from './ride-hud.js';
import { createRideObstacles } from './ride-obstacles.js';
import { createRidePhysics } from './ride-physics.js';
import { keepRecord, secondsText } from './ride-record.js';
import { createSteer } from './ride-steer.js';
import { WALK_RADIUS } from '../scene/measures.js';
import { readHat } from '../walker/walker-figure.js';

const CUT_AT = 1.15;
const DIP_MS = 140;
const SPIN = 0.9;
const HOP_SECONDS = 0.45;
const HOP_HEIGHT = 0.2;
const CHEER_MS = 1700;
const CAMERA_FOLLOW = 0.55;
const WALL_SIDE_MAX = 0.1;

export const createRide = ({ stage, walker, layout, page, closeView, sound, result, still }) => {
  const course = courseOf(layout),
    canvas = stage.renderer.domElement,
    obstacles = createRideObstacles(stage.tower, layout, course),
    steer = createSteer(canvas),
    hud = createHud(),
    status = document.getElementById('status'),
    listeners = new Set();
  let active = false,
    starting = false,
    cancelled = false,
    inside = false,
    cutting = false,
    physics = null,
    hat = null,
    hatLoad = null,
    hatId = null,
    frameId = 0,
    last = 0,
    spin = 0,
    bumpedAt = -1,
    cheerTimer = 0;

  const announce = text => (status.textContent = text);
  const tell = () => listeners.forEach(fn => fn(active));

  const prepare = () => {
    const id = readHat();
    if (hatLoad && id === hatId) return hatLoad;
    hatId = id;
    hat?.dispose();
    hat = null;
    const load = createHatFlight(stage, stage.wake)
      .catch(() => null)
      .then(flight => {
        if (hatLoad === load) hat = flight;
        else flight?.dispose();
        return hat;
      });
    hatLoad = load;
    return load;
  };

  const dip = change =>
    new Promise(resolve => {
      document.body.dataset.skift = 'ja';
      setTimeout(
        () => {
          change();
          stage.wake();
          requestAnimationFrame(() => {
            document.body.dataset.skift = '';
            resolve();
          });
        },
        still ? 0 : DIP_MS,
      );
    });

  const lane = state => {
    stage.walkerAnchor.position.z = WALK_RADIUS - state.across * REACH;
    const since = state.time - bumpedAt;
    let hop = 0,
      shake = 0;
    if (bumpedAt >= 0 && since < HOP_SECONDS)
      hop = HOP_HEIGHT * Math.sin((Math.PI * since) / HOP_SECONDS);
    if (bumpedAt >= 0 && since < 0.6) shake = Math.sin(since * 40) * 0.06 * Math.exp(-since * 7);
    stage.walkerAnchor.position.y = hop;
    stage.setDrift(Math.min(WALL_SIDE_MAX, -state.across * REACH * CAMERA_FOLLOW), shake);
  };

  const enterInside = () => {
    if (cutting || inside) return;
    cutting = true;
    dip(() => {
      stage.setInside(true);
      obstacles.setNight(stage.night);
      obstacles.show(true);
      inside = true;
      cutting = false;
    });
  };

  const tick = now => {
    frameId = 0;
    if (!active) return;
    const dt = Math.min(0.05, (now - last) / 1000) || 0.016;
    last = now;
    const events = physics.step(dt, steer.read(dt)),
      { state } = physics;
    stage.setProgress(state.slot);
    if (state.time >= CUT_AT) enterInside();
    if (inside) {
      obstacles.update(state.slot);
      lane(state);
    }
    spin += state.speed * dt * SPIN;
    walker.figure.ball(true, spin);
    hud.update(state.time);
    sound.rideSpeed(state.speed);
    for (const event of events)
      if (event.type === 'bump') {
        bumpedAt = state.time;
        sound.bump();
      } else if (event.type === 'done') return finish(state.time);
    frameId = requestAnimationFrame(tick);
  };

  const leave = async () => {
    active = false;
    cancelAnimationFrame(frameId);
    frameId = 0;
    steer.stop();
    sound.rideEnd();
    hud.hide();
    await dip(() => {
      inside = false;
      obstacles.show(false);
      stage.setDrift(0, 0);
      stage.setInside(false);
      stage.walkerAnchor.position.set(0, 0, WALK_RADIUS);
      stage.setProgress(0);
      walker.figure.ball(false);
      walker.figure.face(1);
    });
    document.body.dataset.rejse = '';
    page.lock(false);
    page.sync();
    closeView.hold(false);
    tell();
  };

  const finish = async time => {
    const seconds = Math.round(time * 10) / 10;
    await leave();
    const record = keepRecord(seconds);
    result.show({ seconds, ...record });
    announce(`Du trillede ned på ${secondsText(seconds)} sekunder.`);
    sound.fanfare();
    walker.figure.pose('jubel');
    if (hat) hat.land('staa', 1).then(() => walker.figure.hat(readHat()));
    else walker.figure.hat(readHat());
    clearTimeout(cheerTimer);
    cheerTimer = setTimeout(() => walker.figure.pose(null), CHEER_MS);
    listeners.forEach(fn => fn(false, { seconds, ...record }));
  };

  const start = async () => {
    if (active || starting || still) return false;
    starting = true;
    cancelled = false;
    await prepare();
    starting = false;
    if (cancelled) return false;
    active = true;
    inside = false;
    cutting = false;
    result.hide();
    page.lock(true);
    closeView.hold(true);
    document.body.dataset.rejse = 'ja';
    obstacles.show(false);
    physics = createRidePhysics(layout, course);
    steer.start();
    hud.show();
    spin = 0;
    bumpedAt = -1;
    clearTimeout(cheerTimer);
    walker.figure.pose(null);
    walker.figure.face(-1);
    walker.figure.hat(null);
    walker.figure.ball(true, 0);
    hat?.fly('kugle', -1);
    sound.rideStart();
    announce('Du triller ned. Træk til siden eller brug pilene for at styre.');
    tell();
    last = performance.now();
    frameId = requestAnimationFrame(tick);
    return true;
  };

  addEventListener('keydown', event => {
    if ((active || starting) && event.key === 'Escape') abort();
  });

  const abort = async () => {
    if (starting) cancelled = true;
    if (!active) return;
    hat?.hide();
    await leave();
    walker.figure.hat(readHat());
    const back = document.getElementById('tril-ned');
    (back && !back.hidden ? back : canvas).focus({ preventScroll: true });
  };

  return {
    start,
    abort,
    prepare,
    onChange: fn => (listeners.add(fn), () => listeners.delete(fn)),
    get active() {
      return active;
    },
    get state() {
      return physics?.state ?? null;
    },
    get course() {
      return course;
    },
    dispose: () => {
      active = false;
      cancelAnimationFrame(frameId);
      steer.dispose();
      obstacles.dispose();
      hat?.dispose();
    },
  };
};
