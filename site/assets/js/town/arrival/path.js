import { smoothstep } from '../../core/easing.js';

// In the width of a house, and the speed in widths a second.
const GATE = 1.875;
const STOP = 0.2;
const QUAY = 7.3;
const SPEED = 1.55;
const ON_THE_QUAY = 0.3;

const GAP = 15;
const CLEAR = 10;
const RISE = 0.35;
const BRAKE = 0.6;
const FRAMES = 20;

/**
 * All in pixels. `gone` is how far the town is pushed out to the right while he is on his way,
 * and `spot` is where on the screen he walks. He stops where the gate stands in the middle of it.
 * `signpost` is how far into the street its first sign hangs, and `gap` keeps the gate clear of it.
 * `west` is the left edge of the first picture, seen from the middle of the gate.
 */
export const planWalk = ({ width, house, figure, home, signpost }) => {
  const gate = house * GATE;
  const stop = (width - gate) / 2 + house * STOP;
  const start = -figure / 2 - 4;
  const speed = house * SPEED;
  const quay = Math.max(house * QUAY, (stop - start) * 2 + (speed * BRAKE) / 2);
  const gap = Math.max(GAP, CLEAR - signpost);
  const away = (width + gate) / 2 + gap;
  const west = stop - start - quay - width / 2;
  return { house, start, stop, home, speed, quay, gap, away, west };
};

const stroll = (distance, speed, rise) => {
  const time = distance / speed + (rise + BRAKE) / 2;
  const at = now => {
    if (now < rise) return (speed * now * now) / (2 * rise);
    if (now > time - BRAKE) return distance - (speed * (time - now) ** 2) / (2 * BRAKE);
    return speed * (now - rise / 2);
  };
  return { time, at };
};

const filmed = (time, frameAt) => {
  const count = Math.ceil(time * FRAMES);
  const frames = Array.from({ length: count + 1 }, (_, i) => frameAt((time * i) / count));
  return { duration: time * 1000, frames };
};

/**
 * In from the left edge of the picture: to the gate, or right on into the town. The picture is
 * raised by `lift` when he gets there, and a little already on the quay, to show the water.
 */
export const walkIn = ({ house, start, stop, home, speed, quay, away }, stopping, lift) => {
  const goal = stopping ? stop : home;
  const gone = stopping ? away : 0;
  const distance = stopping ? quay : quay + away + home - stop;
  const { time, at } = stroll(distance, speed, 0);
  const settled = (2 * (goal - start)) / speed;
  const low = house * ON_THE_QUAY;
  return filmed(time, now => {
    const behind = (goal - start) * (1 - Math.min(now / settled, 1)) ** 2;
    return {
      spot: goal - behind,
      gone: gone + distance - at(now) - behind,
      lift: low + (lift - low) * smoothstep(time * 0.35, time * 0.95, now),
    };
  });
};

/** From the gate to his place in the town. */
export const walkOn = ({ stop, home, speed, away }, lift) => {
  const { time, at } = stroll(away + home - stop, speed, RISE);
  return filmed(time, now => {
    const spot = stop + (home - stop) * smoothstep(0, time, now);
    return {
      spot,
      gone: away - at(now) + spot - stop,
      lift: lift * (1 - smoothstep(0, time * 0.85, now)),
    };
  });
};
