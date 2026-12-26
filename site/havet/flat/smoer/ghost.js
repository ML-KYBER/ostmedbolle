import { clamp } from '../../../assets/js/core/numbers.js';
import { mix } from '../draw.js';
import { heightAt, slopeAt } from './hills.js';

const EVERY = 0.125;
const LIMIT = 740;
const code = value => clamp(Math.round(value), 0, 1295).toString(36).padStart(2, '0');

export const createRecorder = () => {
  let text = '';
  let next = 0;
  let last = 0;
  return {
    sample: ride => {
      if (ride.time < next || text.length >= LIMIT * 4) return;
      next += EVERY;
      const moved = clamp(Math.round(ride.x - last), 0, 1295);
      last += moved;
      text += code(moved) + code((heightAt(last) - ride.y) / 2);
    },
    text: () => text,
  };
};

export const createGhost = text => {
  if (typeof text !== 'string' || text.length < 16 || !/^[0-9a-z]+$/.test(text)) return null;
  const points = [];
  let x = 0;
  for (let i = 0; i + 4 <= text.length; i += 4) {
    x += parseInt(text.slice(i, i + 2), 36);
    points.push([x, heightAt(x) - parseInt(text.slice(i + 2, i + 4), 36) * 2]);
  }
  return time => {
    const index = Math.floor(time / EVERY);
    const from = points[index];
    const to = points[index + 1];
    if (!from || !to) return null;
    const t = time / EVERY - index;
    const px = mix(from[0], to[0], t);
    return {
      x: px,
      y: Math.min(heightAt(px), mix(from[1], to[1], t)),
      turn: Math.atan(slopeAt(px)),
    };
  };
};
