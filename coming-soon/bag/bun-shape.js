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
