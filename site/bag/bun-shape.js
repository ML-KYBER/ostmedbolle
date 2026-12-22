export const MM = 0.05;
export const BUTTER_HEIGHT = { nej: 0, tyndt: 0.03, tykt: 0.1, smeltet: 0.035 };
export const BASE_RADIUS = 1.1;

export const bunHalfHeight = (proof, doughId, amount) => {
  const rise = doughId === 'brioche' ? 0.034 : 0.03;
  const proofGain = proof <= 8 ? proof * rise : 8 * rise - (proof - 8) * 0.07;
  const ovenSpring = 0.06 * Math.min(amount, 1.2);
  return Math.min(0.72, Math.max(0.3, 0.3 + proofGain + ovenSpring));
};

export const bunRadius = proof => BASE_RADIUS + Math.min(proof, 8) * 0.008;

export const stackHeight = (butterId, cheeseMm) => BUTTER_HEIGHT[butterId] + cheeseMm * MM;

export const seededRandom = seed => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const SEGMENTS = 48;
export const CUT_SHARE = 0.4;
const LUMP = { hvede: 0.02, fuldkorn: 0.034, surdej: 0.05, brioche: 0.012 };

const clamp01 = value => Math.min(1, Math.max(0, value));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

export const riseOf = (proof, [low, high]) => ({
  swell: smooth(clamp01(proof / Math.max(1, low))) + 0.14 * clamp01((proof - low) / (high - low)),
  sag: smooth(clamp01((proof - high) / 3)),
});

export const bunForm = ({ doughId, proof, window, amount, risen, baked }) => {
  const { swell, sag } = riseOf(proof, window);
  const s = swell * risen,
    g = sag * risen,
    tall = doughId === 'brioche' ? 1.08 : doughId === 'fuldkorn' ? 0.95 : 1,
    spring = 0.11 * (Math.min(amount, 1.2) / 1.2) * (1 - 0.6 * g) * baked,
    height = (mix(0.58, 0.68, s) * (1 - 0.42 * g) + spring) * tall;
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
  const c = Math.cos(phi),
    s = Math.sin(phi),
    cu = Math.cos(u),
    su = Math.sin(u),
    bump = form.lump * wave(c * cu, s, c * su),
    fold = form.wrinkle * 0.05 * Math.sin(u * 9 + 0.7) * c,
    reach =
      form.radius * (phi > 0 ? Math.pow(Math.max(0, c), form.shoulder) : c) * (1 + bump + fold),
    lift =
      phi < 0
        ? form.equator + (form.equator / form.tuck) * s
        : form.equator + (form.height - form.equator) * s,
    dimple =
      phi > 0 ? form.wrinkle * 0.24 * form.height * Math.exp(-((c / 0.55) ** 2)) * (1 + bump) : 0;
  out[0] = reach * cu;
  out[1] = lift * (1 + bump * 0.5) - dimple;
  out[2] = reach * su;
  return out;
};

export const domeHeightAt = (form, reach) => {
  const ratio = clamp01(reach / form.radius),
    phi = Math.acos(Math.pow(ratio, 1 / form.shoulder));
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
