import { clamp } from '../../../assets/js/core/numbers.js';
import { LIP, SLICES, heightAt, slopeAt } from './hills.js';

const LIGHT = 255;
const HEAVY = 860;
const STUCK = 620;
const DRAG = 0.0004;
const CRAWL = 200;
const FASTEST = 900;
const GOOD = 0.32;
const BAD = 0.72;
const COOL = 340;
const MELT = 0.036;
const GENTLER = [1, 0.66, 0.42, 0.16];
const REACH = 82;
const LONG = 0.22;

export const createRide = easy => {
  const ride = {
    x: 0,
    y: heightAt(0),
    vx: 260,
    vy: 0,
    speed: 260,
    turn: 0,
    grounded: true,
    air: 0,
    combo: 0,
    left: 1,
    melting: 0,
    time: 0,
    slices: SLICES.map(([x, high]) => ({ x, y: heightAt(x) - high, taken: false })),
    taken: 0,
    over: null,
  };
  let events = [];

  const land = () => {
    const slope = slopeAt(ride.x);
    const length = Math.hypot(1, slope);
    const downX = 1 / length;
    const downY = slope / length;
    const along = ride.vx * downX + ride.vy * downY;
    const across = Math.abs(ride.vx * -downY + ride.vy * downX);
    const angle = Math.atan2(across, Math.max(1, along));
    const long = ride.air > LONG;
    ride.speed = Math.max(CRAWL * 0.8, along);
    if (long && angle < GOOD && slope > 0.06) {
      ride.combo++;
      ride.speed = ride.speed * 1.05 + 46;
      events.push(['good', ride.combo]);
    } else if (long && angle > BAD) {
      ride.combo = 0;
      ride.speed *= 0.86;
      events.push(['bad', angle]);
    } else if (long) events.push(['soft', angle]);
    ride.air = 0;
    ride.grounded = true;
  };

  const weight = hold => {
    if (!hold) return LIGHT;
    return ride.grounded && slopeAt(ride.x) < 0 ? STUCK : HEAVY;
  };

  const roll = (dt, hold, pull) => {
    const slope = slopeAt(ride.x);
    const length = Math.hypot(1, slope);
    const downX = 1 / length;
    const downY = slope / length;
    ride.speed += (pull * downY - DRAG * ride.speed * ride.speed) * dt;
    if (ride.speed < CRAWL) ride.speed += (CRAWL - ride.speed) * 6 * dt;
    ride.speed = Math.min(FASTEST, ride.speed);
    ride.vx = downX * ride.speed;
    ride.vy = downY * ride.speed;
    const x = ride.x + ride.vx * dt;
    const fall = ride.y + ride.vy * dt + pull * dt * dt * 0.5;
    const ground = heightAt(x);
    ride.x = x;
    if (fall >= ground - 0.02 || hold) {
      ride.y = ground;
      return;
    }
    ride.grounded = false;
    ride.y = fall;
    ride.vy += pull * dt;
    events.push(['off']);
  };

  const fly = (dt, pull) => {
    ride.air += dt;
    ride.vy += pull * dt;
    ride.vx *= 1 - 0.02 * dt;
    ride.x += ride.vx * dt;
    ride.y += ride.vy * dt;
    ride.speed = Math.hypot(ride.vx, ride.vy);
    const ground = heightAt(ride.x);
    if (ride.air > LONG && ride.air - dt <= LONG) events.push(['fly']);
    if (ride.y < ground) return;
    ride.y = ground;
    land();
  };

  const melt = dt => {
    ride.melting = clamp((COOL - ride.speed) / (COOL - CRAWL));
    ride.left = Math.max(0, ride.left - MELT * (GENTLER[easy] ?? 1) * ride.melting * dt);
  };

  const takeSlices = () => {
    for (const slice of ride.slices) {
      if (slice.taken || Math.hypot(slice.x - ride.x, slice.y - (ride.y - 40)) >= REACH) continue;
      slice.taken = true;
      ride.taken++;
      events.push(['slice', slice]);
    }
  };

  const step = (dt, hold) => {
    events = [];
    const pull = weight(hold);
    ride.time += dt;
    if (ride.grounded) roll(dt, hold, pull);
    else fly(dt, pull);
    melt(dt);
    takeSlices();
    if (ride.left <= 0) ride.over = 'sovs';
    else if (ride.x >= LIP) ride.over = 'spring';
    return events;
  };

  return { state: ride, step };
};
