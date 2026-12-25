const FLOAT = 0.2;
const REST = 0.12;

export const swimStrength = (speed, shove) =>
  0.25 + Math.min(0.35, speed * 0.6) + Math.min(0.5, shove * 0.12);

const swimArms = ({ shoulder, elbow, leftArm }, t, swim) => {
  const float = REST * (Math.sin(t * 2.0 * 1.2 + 0.9) + 0.4 * Math.sin(t * 2.0 * 2.1 + 2.2));
  shoulder.rotation.set(
    float + swim * Math.sin(t * 1.9 + 1.0) * 0.4,
    FLOAT * 0.5 * Math.sin(t * 2.0 * 0.9 + 1.2),
    float * 0.6 + swim * (Math.sin(t * 2.2) * 0.5 + 0.35),
  );
  elbow.rotation.set(float * 0.5, 0, float * 0.4 + swim * (Math.sin(t * 2.2 + 0.8) * 0.45 + 0.4));
  leftArm.rotation.set(
    -0.8 +
      REST * (Math.sin(t * 2.0 * 1.3 + 0.4) + 0.5 * Math.sin(t * 2.0 * 2.4 + 1.1)) +
      swim * (Math.sin(t * 2.0 + 1.5) * 0.45 - 0.3),
    1.0,
    REST * 0.7 * Math.sin(t * 2.0 + 1.7) + swim * Math.sin(t * 1.8 + 0.5) * 0.4,
  );
};

const swimLegs = ({ leftLeg, rightLeg }, t, swim) => {
  const kick = Math.sin(t * 3.0);
  leftLeg.rotation.set(
    REST * (Math.sin(t * 2.0 * 1.1 + 2.1) + 0.4 * Math.sin(t * 2.0 * 2.0 + 0.3)) +
      swim * kick * 0.7,
    0,
    REST * 0.5 * Math.sin(t * 2.0 * 1.3 + 0.6) + swim * Math.sin(t * 3.0 + 0.5) * 0.22,
  );
  rightLeg.rotation.set(
    REST * (Math.sin(t * 2.0 * 1.2 + 3.4) + 0.4 * Math.sin(t * 2.0 * 2.2 + 1.5)) -
      swim * kick * 0.7,
    0,
    REST * 0.5 * Math.sin(t * 2.0 * 1.25 + 2.8) - swim * Math.sin(t * 3.0 + 0.5) * 0.22,
  );
};

export const moveLimbs = (limbs, t, strength) => {
  swimArms(limbs, t, strength);
  swimLegs(limbs, t, strength);
  limbs.head.rotation.set(
    0.072 * Math.sin(t * 0.9 + 1.1) + strength * 0.2,
    0.09 * Math.sin(t * 0.7 + 0.3),
    0.045 * Math.sin(t * 0.5 + 2.0),
  );
};
