import { clamp } from '../../assets/js/core/utils.js';

export const MM = 0.05;
export const BUTTER_HEIGHT = { nej: 0, tyndt: 0.03, tykt: 0.1, smeltet: 0.035 };
const BASE_RADIUS = 1.1;

export const bunHalfHeight = (proof, doughId, amount) => {
  const rise = doughId === 'brioche' ? 0.034 : 0.03;
  const proofGain = proof <= 8 ? proof * rise : 8 * rise - (proof - 8) * 0.07;
  const ovenSpring = 0.06 * Math.min(amount, 1.2);
  return Math.min(0.72, Math.max(0.3, 0.3 + proofGain + ovenSpring));
};

export const bunRadius = proof => BASE_RADIUS + Math.min(proof, 8) * 0.008;

export const SEGMENTS = 48;
const CUT_SHARE = 0.4;
const TALL = { hvede: 1, fuldkorn: 0.95, surdej: 1, brioche: 1.08 };
const LUMP = { hvede: 0.02, fuldkorn: 0.034, surdej: 0.05, brioche: 0.012 };

const clamp01 = value => clamp(value, 0, 1);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

const riseOf = (proof, [low, high]) => ({
  swell: smooth(clamp01(proof / Math.max(1, low))) + 0.14 * clamp01((proof - low) / (high - low)),
  sag: smooth(clamp01((proof - high) / 3)),
});

export const bunForm = ({ doughId, proof, proofRange, amount, risen, baked }) => {
  const { swell, sag } = riseOf(proof, proofRange);
  const s = swell * risen;
  const g = sag * risen;
  const spring = 0.11 * (Math.min(amount, 1.2) / 1.2) * (1 - 0.6 * g) * baked;
  const height = (mix(0.58, 0.68, s) * (1 - 0.42 * g) + spring) * TALL[doughId];
  return {
    radius: mix(0.56, 0.655, Math.min(1, s)) + 0.02 * Math.max(0, s - 1) + 0.085 * g,
    height,
    equator: height * mix(0.44, 0.36, baked),
    tuck: mix(0.5, 0.62, baked) - 0.16 * g,
    shoulder: mix(0.82, 0.74, baked),
    lump: LUMP[doughId] * mix(1.3, 1, baked),
    wrinkle: g,
  };
};

const wave = (x, y, z) =>
  Math.sin(x * 5.1 + 1.3) * Math.sin(y * 4.3 + 0.4) * Math.sin(z * 5.7 + 0.2);

export const bottomAngle = form => -Math.asin(form.tuck);

export const cutAngle = form => {
  const y = form.height * CUT_SHARE;
  return y >= form.equator
    ? Math.asin((y - form.equator) / (form.height - form.equator))
    : Math.asin(((y - form.equator) * form.tuck) / form.equator);
};

export const domePoint = (form, u, phi, out) => {
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  const cu = Math.cos(u);
  const su = Math.sin(u);
  const bump = form.lump * wave(c * cu, s, c * su);
  const fold = form.wrinkle * 0.05 * Math.sin(u * 9 + 0.7) * c;
  const reach =
    form.radius * (phi > 0 ? Math.pow(Math.max(0, c), form.shoulder) : c) * (1 + bump + fold);
  const lift =
    phi < 0
      ? form.equator + (form.equator / form.tuck) * s
      : form.equator + (form.height - form.equator) * s;
  const dimple =
    phi > 0 ? form.wrinkle * 0.24 * form.height * Math.exp(-((c / 0.55) ** 2)) * (1 + bump) : 0;
  out[0] = reach * cu;
  out[1] = lift * (1 + bump * 0.5) - dimple;
  out[2] = reach * su;
  return out;
};

export const domeHeightAt = (form, reach) => {
  const ratio = clamp01(reach / form.radius);
  const phi = Math.acos(Math.pow(ratio, 1 / form.shoulder));
  return (
    form.equator +
    (form.height - form.equator) * Math.sin(phi) -
    form.wrinkle * 0.24 * form.height * Math.exp(-((Math.cos(phi) / 0.55) ** 2))
  );
};

export const faceOf = form => {
  const phi = cutAngle(form);
  return {
    y: form.height * CUT_SHARE,
    radius: form.radius * (phi > 0 ? Math.pow(Math.cos(phi), form.shoulder) : Math.cos(phi)),
  };
};
