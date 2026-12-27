import { clamp } from '../core/numbers.js';

const RUN = 1.25;
const DASH = 1.9;
const SPRING = 60;
const GRIP = 500;
const RAMP = 0.22;
const COAST = 0.4;

/** How far a new push has to pull at the barrier before he goes down to the boats. */
export const PULL = 48;
/** A press shorter than this is a tap, and a tap goes to the next stop. */
export const TAP = 200;

const gripOf = (braking, dragging) => {
  if (braking) return 4;
  return dragging ? 2 : 1;
};

const createHand = () => {
  const hand = { held: 0, since: 0, dragging: false, charging: false, grabbedAt: 0, pulled: 0 };
  const letLoose = () => {
    hand.held = 0;
    hand.dragging = false;
    hand.charging = false;
  };
  return Object.assign(hand, { letLoose });
};

export const createWalk = ({ section, walker }, way, { calm, blocked, show, onEnd }) => {
  const walk = { at: 0, speed: 0, target: 0, top: way.speed, entered: false };
  const hand = createHand();
  let haste = 0;
  let loop = 0;
  let lastFrame = 0;

  const beforeSign = () => Math.max(walk.at, way.sign);
  const quick = spot => Math.max(way.speed, Math.abs(spot - walk.at) / RUN);

  const stop = () => {
    if (loop) cancelAnimationFrame(loop);
    loop = 0;
    hand.letLoose();
    walk.speed = 0;
  };
  const jumpTo = spot => {
    stop();
    walk.at = walk.target = way.within(spot);
    show();
  };
  const release = () => {
    if (!hand.held) return;
    hand.held = 0;
    walk.target = way.within(walk.at + walk.speed * 0.15, beforeSign());
  };
  const enterMouth = () => {
    stop();
    walk.entered = true;
    walk.at = walk.target = way.mouth;
    show();
    onEnd('mouth');
  };
  const goOut = () => {
    jumpTo(way.floor);
    if (!blocked()) onEnd('barrier');
  };

  const hurry = dt => {
    const forward = hand.held > 0 || hand.charging;
    const pushing = forward || (hand.dragging && walk.target > walk.at + 1);
    const running = pushing && walk.at > way.mouth - section.clientWidth * 0.6;
    haste = clamp(haste + (running ? dt / 0.8 : -dt / 0.3), 0, 1);
    if (haste && (forward || hand.dragging))
      walk.top = Math.max(walk.top, way.speed * (1 + (DASH - 1) * haste));
    walker.classList.toggle('loeber', haste > 0.1);
  };

  const move = dt => {
    if (hand.held) walk.target = way.within(walk.at + hand.held * walk.top);
    if (hand.held > 0 || hand.charging) walk.target = walk.at + walk.top;
    const spring = hand.dragging ? GRIP : SPRING;
    const pull = spring * (walk.target - walk.at) - 2 * Math.sqrt(spring) * walk.speed;
    const braking = walk.speed && Math.sign(pull) !== Math.sign(walk.speed);
    const limit = (walk.top / RAMP) * gripOf(braking, hand.dragging);
    walk.speed = clamp(walk.speed + clamp(pull, -limit, limit) * dt, -walk.top, walk.top);
    const moved = walk.at + walk.speed * dt;
    walk.at = way.within(moved);
    if (walk.at !== moved) walk.speed = 0;
  };
  const arrived = () =>
    !hand.held &&
    !hand.dragging &&
    Math.abs(walk.target - walk.at) < 0.5 &&
    Math.abs(walk.speed) < 10;

  const step = now => {
    loop = 0;
    const dt = clamp((now - lastFrame) / 1000, 0, 0.05);
    lastFrame = now;
    if (hand.held && blocked()) release();
    if (hand.held < 0 && now - hand.since > TAP && way.atBarrier(walk.at)) return goOut();
    if (hand.charging && blocked()) {
      hand.charging = false;
      walk.target = way.within(walk.at + walk.speed * 0.1, beforeSign());
    }
    hurry(dt);
    if (walk.entered) walk.entered = walk.at >= way.mouth - 2;
    else if (walk.at >= way.mouth - 1 && !blocked()) return enterMouth();
    move(dt);
    const done = arrived();
    if (done) {
      walk.at = walk.target;
      walk.speed = 0;
      if (haste) {
        haste = 0;
        walker.classList.remove('loeber');
      }
    }
    show();
    if (!done) loop = requestAnimationFrame(step);
  };
  const run = () => {
    if (loop || calm) return;
    lastFrame = performance.now();
    loop = requestAnimationFrame(step);
  };

  const walkOn = (spot, hasty = false) => {
    if (calm) return jumpTo(spot);
    hand.letLoose();
    walk.target = way.within(spot);
    walk.top = hasty ? quick(walk.target) : way.speed;
    run();
  };
  const goTo = (index, instant = false) => {
    const spot = way.anchors[clamp(index, 0, way.last)];
    if (instant) jumpTo(spot);
    else walkOn(spot, true);
  };
  const runIn = () => {
    if (walk.entered || blocked()) return;
    if (calm) {
      jumpTo(way.mouth);
      enterMouth();
      return;
    }
    hand.letLoose();
    hand.charging = true;
    walk.target = way.mouth;
    walk.top = Math.max(way.speed, (way.sign - walk.at) / RUN);
    run();
  };
  const stepHouse = (direction, near = false, free = true) => {
    const underway = !hand.held && Math.sign(walk.target - walk.at) === direction;
    const from = underway ? walk.target : walk.at;
    const best = way.nextStop(from, direction);
    if (best >= 0) return walkOn(way.anchors[best]);
    if (direction > 0) {
      if ((near ? walk.at : from) < way.sign - 2) return walkOn(way.sign);
      if (free) runIn();
      return;
    }
    if (!way.atBarrier(hand.held ? hand.grabbedAt : walk.at)) return walkOn(way.floor, true);
    if (free) goOut();
  };

  const hold = direction => {
    if (calm) return;
    hand.letLoose();
    hand.held = direction;
    hand.since = performance.now();
    hand.grabbedAt = walk.at;
    walk.top = way.speed;
    run();
  };
  const nudge = (delta, free = false) => {
    if (hand.held || hand.dragging || hand.charging) return;
    walk.top = way.speed;
    const reach = way.speed * 0.35;
    walk.target = way.within(
      clamp(walk.target + delta, walk.at - reach, walk.at + reach),
      free ? way.mouth : beforeSign(),
    );
    run();
  };
  const grab = () => {
    const moving = Math.abs(walk.speed) > 60;
    hand.letLoose();
    hand.dragging = true;
    hand.pulled = 0;
    walk.top = way.speed;
    walk.speed = 0;
    walk.target = hand.grabbedAt = walk.at;
    return moving;
  };
  const pullsOut = distance => way.atBarrier(hand.grabbedAt) && distance >= PULL;
  const dragBy = distance => {
    if (!hand.dragging) return;
    hand.pulled = distance;
    if (pullsOut(distance)) return goOut();
    walk.target = way.within(hand.grabbedAt - distance);
    run();
  };
  const letGo = speed => {
    if (!hand.dragging) return;
    hand.dragging = false;
    const coast = clamp(-speed, -walk.top, walk.top) * COAST;
    if (pullsOut(hand.pulled - coast)) return goOut();
    const reach = walk.top * 0.6;
    walk.target = way.within(
      clamp(walk.target + coast, walk.at - reach, walk.at + reach),
      hand.grabbedAt >= way.sign - 2 ? way.mouth : beforeSign(),
    );
    run();
  };
  const halt = () => {
    if (calm) return;
    hand.letLoose();
    walk.target = way.within(walk.at + walk.speed * 0.1, beforeSign());
    run();
  };

  const slideTo = spot => {
    walk.at = spot;
    walk.speed = 0;
    if (!loop) walk.target = spot;
  };
  const comeBack = spot => {
    walk.entered = spot === 'mouth';
    haste = 0;
    walker.classList.remove('loeber');
    jumpTo(walk.entered ? way.mouth : way.sign);
    walker.classList.remove('baglaens');
  };
  const comeOut = seconds => {
    walk.target = way.sign;
    walk.top = (way.mouth - way.sign) / seconds;
    run();
  };

  return Object.assign(walk, {
    jumpTo,
    goOut,
    walkOn,
    goTo,
    runIn,
    stepHouse,
    hold,
    release,
    nudge,
    grab,
    dragBy,
    letGo,
    halt,
    slideTo,
    comeBack,
    comeOut,
  });
};
