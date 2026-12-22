import { SEA } from '../game/places.js';

const GRAVITY = 9.8;
const STEEP = 0.8;
const SWELL = [
  { heading: 0.5, length: 23, height: 0.46 },
  { heading: 0.98, length: 13, height: 0.24 },
  { heading: -0.35, length: 7.4, height: 0.12 },
  { heading: 1.7, length: 4.3, height: 0.06 },
];
export const SHELTER = { near: 0.28, reach: 24 };
export const FLAT_EDGE = 18;

const smooth = (from, to, value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export const waves = SWELL.map(({ heading, length, height }) => {
  const k = (Math.PI * 2) / length;
  return {
    x: Math.sin(heading),
    z: Math.cos(heading),
    k,
    span: length,
    height,
    speed: Math.sqrt(GRAVITY * k),
    pinch: STEEP / (k * height * SWELL.length),
  };
});

let shoreAt = () => 1000;

export const useShore = at => {
  shoreAt = at;
};

export const setSwell = share =>
  waves.forEach((wave, i) => {
    wave.height = SWELL[i].height * share;
    wave.pinch = Math.min(
      STEEP / (wave.k * SWELL[i].height * SWELL.length),
      0.94 / Math.max(0.0001, wave.k * wave.height * SWELL.length),
    );
  });

export const roller = { x: 0, z: 0, dx: 0, dz: 1, height: 0, width: 4.4, long: 30 };

const rollerAt = (x, z) => {
  if (roller.height < 0.01) return 0;
  const ox = x - roller.x,
    oz = z - roller.z,
    along = (ox * roller.dx + oz * roller.dz) / roller.width,
    across = (ox * roller.dz - oz * roller.dx) / roller.long;
  return roller.height * Math.exp(-along * along - across * across);
};

const edgeOf = (x, z) => Math.max(SEA.west - x, x - SEA.east, SEA.north - z, z - SEA.south);

export const strengthAt = (x, z) =>
  (SHELTER.near + (1 - SHELTER.near) * smooth(0, SHELTER.reach, shoreAt(x, z))) *
  (1 - smooth(-FLAT_EDGE, 0, edgeOf(x, z)));

const moved = [0, 0, 0];
const push = (x, z, time, strength, away) => {
  moved[0] = moved[1] = moved[2] = 0;
  for (const wave of waves) {
    const calm =
      away > wave.span * 5
        ? strength * (1 - smooth(wave.span * 5, wave.span * 16, away))
        : strength;
    if (calm <= 0) continue;
    const phase = wave.k * (wave.x * x + wave.z * z) - wave.speed * time,
      sway = wave.pinch * wave.height * Math.cos(phase) * calm;
    moved[0] += sway * wave.x;
    moved[1] += wave.height * Math.sin(phase) * calm;
    moved[2] += sway * wave.z;
  }
  return moved;
};

export const heightAt = (x, z, time, away = 0) => {
  const strength = strengthAt(x, z);
  let px = x,
    pz = z;
  for (let i = 0; i < 2; i++) {
    const [dx, , dz] = push(px, pz, time, strength, away);
    px = x - dx;
    pz = z - dz;
  }
  return push(px, pz, time, strength, away)[1] + rollerAt(x, z) * strength;
};
