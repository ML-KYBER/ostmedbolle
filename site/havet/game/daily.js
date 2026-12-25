import { seededRandom } from '../../assets/js/core/random.js';
import { PLACES, SEA, distance, placeOf } from './places.js';

const FREIGHT_TO = ['fyr', 'ost', 'smoer', 'sael', 'vrag'];
export const BOTTLES = 5;

export const dayKey = (now = new Date()) =>
  [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part, i) => String(part).padStart(i ? 2 : 4, '0'))
    .join('-');

export const seededFrom = text => {
  let seed = 2166136261;
  for (const letter of text) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619);
  return seededRandom(seed);
};

export const openSpot = (random, { clear = 18, keep = 30, others = [], apart = 40 } = {}) => {
  for (let tries = 0; tries < 200; tries++) {
    const spot = {
      x: SEA.west + keep + random() * (SEA.east - SEA.west - keep * 2),
      z: SEA.north + keep + random() * (SEA.south - SEA.north - keep * 2),
    };
    if (spot.z > -40) continue;
    if (PLACES.some(place => distance(place, spot) < place.shore + clear)) continue;
    if (others.some(other => distance(other, spot) < apart)) continue;
    return spot;
  }
  return { x: 0, z: -90 };
};

export const bottlesFor = (day, visits) => {
  const random = seededFrom(`flaske ${day}`),
    pool = [...visits],
    list = [];
  for (let i = 0; i < BOTTLES && pool.length; i++) {
    const spot = openSpot(random, { others: list, apart: 110 }),
      [visit] = pool.splice(Math.floor(random() * pool.length), 1);
    list.push({ ...spot, index: i, visit });
  }
  return list;
};

export const freightFor = day =>
  placeOf(FREIGHT_TO[Math.floor(seededFrom(`fragt ${day}`)() * FREIGHT_TO.length)]);
