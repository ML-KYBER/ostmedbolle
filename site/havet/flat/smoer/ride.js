import { clamp } from '../draw.js';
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
    airTime: 0,
    combo: 0,
    left: 1,
    melting: 0,
    time: 0,
    slices: SLICES.map(([x, high]) => ({ x, y: heightAt(x) - high, taken: false })),
    taken: 0,
    over: null,
  };
  let events = [];

  const land = (slope, tx, ty) => {
    const along = ride.vx * tx + ride.vy * ty,
      across = Math.abs(ride.vx * -ty + ride.vy * tx),
      angle = Math.atan2(across, Math.max(1, along)),
      long = ride.air > 0.22;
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
    ride.airTime += ride.air;
    ride.air = 0;
    ride.grounded = true;
  };

  const step = (dt, hold) => {
    events = [];
    const uphill = ride.grounded && slopeAt(ride.x) < 0,
      g = hold ? (uphill ? STUCK : HEAVY) : LIGHT;
    ride.time += dt;
    if (ride.grounded) {
      const slope = slopeAt(ride.x),
        long = Math.hypot(1, slope),
        tx = 1 / long,
        ty = slope / long;
      ride.speed += (g * ty - DRAG * ride.speed * ride.speed) * dt;
      if (ride.speed < CRAWL) ride.speed += (CRAWL - ride.speed) * 6 * dt;
      ride.speed = Math.min(FASTEST, ride.speed);
      ride.vx = tx * ride.speed;
      ride.vy = ty * ride.speed;
      const x = ride.x + ride.vx * dt,
        fall = ride.y + ride.vy * dt + g * dt * dt * 0.5,
        ground = heightAt(x);
      ride.x = x;
      if (fall < ground - 0.02 && !hold) {
        ride.grounded = false;
        ride.y = fall;
        ride.vy += g * dt;
        events.push(['off']);
      } else ride.y = ground;
    } else {
      ride.air += dt;
      ride.vy += g * dt;
      ride.vx *= 1 - 0.02 * dt;
      ride.x += ride.vx * dt;
      ride.y += ride.vy * dt;
      ride.speed = Math.hypot(ride.vx, ride.vy);
      const ground = heightAt(ride.x);
      if (ride.air > 0.22 && ride.air - dt <= 0.22) events.push(['fly']);
      if (ride.y >= ground) {
        const slope = slopeAt(ride.x),
          long = Math.hypot(1, slope);
        ride.y = ground;
        land(slope, 1 / long, slope / long);
      }
    }
    const warm = clamp((COOL - ride.speed) / (COOL - CRAWL));
    ride.melting = warm;
    ride.left = Math.max(0, ride.left - MELT * (GENTLER[easy] ?? 1) * warm * dt);
    for (const slice of ride.slices)
      if (!slice.taken && Math.hypot(slice.x - ride.x, slice.y - (ride.y - 40)) < REACH) {
        slice.taken = true;
        ride.taken++;
        events.push(['slice', slice]);
      }
    if (ride.left <= 0) ride.over = 'sovs';
    else if (ride.x >= LIP) ride.over = 'spring';
    return events;
  };

  return { state: ride, step };
};
