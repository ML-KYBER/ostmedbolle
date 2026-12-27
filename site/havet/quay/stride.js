import { clamp } from '../../assets/js/core/numbers.js';

const SPRING = 60;
const GRIP = 500;
const RAMP = 0.22;
const COAST = 0.4;
const RUN = 1.25;

/**
 * Turns pushes into a place on the quay, with the weight of the walk in the street.
 * `way` has the exit, the sign before it, the end, the stops from left to right and the speed.
 */
export const createStride = way => {
  const stride = { at: way.end, speed: 0, target: way.end, top: way.speed, out: false };
  const hand = { held: 0, dragging: false, leaving: false, grabbedAt: 0 };

  const within = (spot, from = way.exit) => clamp(spot, from, way.end);
  const beforeSign = () => Math.min(stride.at, way.sign);
  const atSign = (spot = stride.at) => spot <= way.sign + 2;
  const quick = spot => Math.max(way.speed, Math.abs(spot - stride.at) / RUN);

  const letLoose = () => {
    hand.held = 0;
    hand.dragging = hand.leaving = false;
  };
  const put = spot => {
    letLoose();
    stride.at = stride.target = within(spot);
    stride.speed = 0;
    stride.out = false;
  };
  const go = (spot, hasty = true) => {
    letLoose();
    stride.target = within(spot, atSign() ? way.exit : way.sign);
    stride.top = hasty ? quick(stride.target) : way.speed;
  };
  const leave = () => {
    letLoose();
    hand.leaving = true;
    stride.target = way.exit;
    stride.top = quick(way.exit);
  };
  const halt = () => {
    letLoose();
    stride.target = within(stride.at + stride.speed * 0.1, beforeSign());
  };
  const release = () => {
    if (!hand.held && !hand.dragging) return;
    letLoose();
    stride.target = within(stride.at + stride.speed * 0.15, beforeSign());
  };
  const hold = direction => {
    letLoose();
    hand.held = direction;
    stride.top = way.speed;
  };

  const nextStop = direction => {
    const underway = !hand.held && Math.sign(stride.target - stride.at) === direction;
    const from = underway ? stride.target : stride.at;
    const ahead = way.stops.filter(stop => (stop - from) * direction > 2);
    return direction > 0 ? ahead[0] : ahead.at(-1);
  };
  const step = (direction, free = true) => {
    const stop = nextStop(direction);
    if (stop !== undefined) go(stop, false);
    else if (direction < 0 && free && atSign()) leave();
    else release();
  };

  const nudge = (delta, free = false) => {
    if (hand.held || hand.dragging || hand.leaving) return;
    const reach = way.speed * 0.35;
    stride.top = way.speed;
    stride.target = within(
      clamp(stride.target + delta, stride.at - reach, stride.at + reach),
      free ? way.exit : beforeSign(),
    );
  };

  const grab = () => {
    const moving = Math.abs(stride.speed) > 60;
    letLoose();
    hand.dragging = true;
    hand.grabbedAt = stride.target = stride.at;
    stride.top = way.speed;
    stride.speed = 0;
    return moving;
  };
  const dragBy = distance => {
    if (!hand.dragging) return;
    const from = atSign(hand.grabbedAt) ? way.exit : way.sign;
    stride.target = within(hand.grabbedAt - distance, from);
  };
  const letGo = speed => {
    if (!hand.dragging) return;
    hand.dragging = false;
    const coast = clamp(-speed, -stride.top, stride.top) * COAST;
    const reach = stride.top * 0.6;
    stride.target = within(
      clamp(stride.target + coast, stride.at - reach, stride.at + reach),
      atSign(hand.grabbedAt) ? way.exit : beforeSign(),
    );
  };

  const grip = braking => {
    if (braking) return 4;
    return hand.dragging ? 2 : 1;
  };
  const move = dt => {
    if (hand.held) stride.target = within(stride.at + hand.held * stride.top);
    if (hand.held < 0 || hand.leaving) stride.target = stride.at - stride.top;
    const spring = hand.dragging ? GRIP : SPRING;
    const pull = spring * (stride.target - stride.at) - 2 * Math.sqrt(spring) * stride.speed;
    const braking = stride.speed && Math.sign(pull) !== Math.sign(stride.speed);
    const limit = (stride.top / RAMP) * grip(braking);
    stride.speed = clamp(stride.speed + clamp(pull, -limit, limit) * dt, -stride.top, stride.top);
    const moved = stride.at + stride.speed * dt;
    stride.at = within(moved);
    if (stride.at !== moved) stride.speed = 0;
  };

  return Object.assign(stride, {
    put,
    go,
    leave,
    halt,
    release,
    hold,
    step,
    nudge,
    grab,
    dragBy,
    letGo,
    atSign,

    arrived() {
      const near = Math.abs(stride.target - stride.at) < 0.5 && Math.abs(stride.speed) < 10;
      return near && !hand.held && !hand.dragging;
    },

    /** Says true once, in the moment he walks out. */
    update(dt) {
      if (stride.out) stride.out = stride.at <= way.exit + 2;
      move(dt);
      if (stride.out || stride.at > way.exit + 1) return false;
      stride.out = true;
      letLoose();
      stride.target = stride.at;
      return true;
    },
  });
};
