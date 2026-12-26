import { THREE } from '../kit.js';
import { EYE, brow, drop, face, lid, mouths, pupil } from './kraken-face.js';

const MOODS = {
  vred: { tilt: 0.62, lift: -0.42, lid: 0.5, pupil: 0.56, tremble: 0.02, mouth: 0 },
  forskraekket: { tilt: -0.3, lift: 0.5, lid: 0, pupil: 0.55, tremble: 0.07, mouth: 1 },
  trist: { tilt: -0.5, lift: 0.12, lid: 0.3, pupil: 1.18, tremble: 0.015, mouth: 2 },
  glad: { tilt: -0.14, lift: 0.4, lid: 0.04, pupil: 1.22, tremble: 0, mouth: 3 },
};

const buildEye = side => {
  const hinge = new THREE.Group();
  const dot = pupil();
  const cover = lid();
  const arch = brow(side);
  const tear = drop();
  hinge.position.set(side * EYE.x, EYE.y, EYE.z);
  hinge.add(dot, cover);
  return { side, hinge, dot, cover, arch, tear };
};

const easeMood = (now, goal, ease) => {
  now.tilt += (goal.tilt - now.tilt) * ease;
  now.lift += (goal.lift - now.lift) * ease;
  now.lid += (goal.lid - now.lid) * ease;
  now.pupil += (goal.pupil - now.pupil) * ease;
  now.tremble += (goal.tremble - now.tremble) * ease;
};

const poseBody = (body, now, goal, t) => {
  const glad = goal === MOODS.glad;
  const breath = Math.sin(t * 1.5);
  body.position.x = now.tremble * Math.sin(t * 31);
  body.rotation.z = (glad ? 0.09 : 0.035) * Math.sin(t * (glad ? 3 : 0.9));
  body.rotation.x = goal === MOODS.trist ? 0.07 : 0;
  body.scale.set(1 + 0.012 * breath, 1 - 0.014 * breath, 1 + 0.012 * breath);
};

const shedTear = (tear, side, delay, t) => {
  const fall = (t * 0.42 + delay) % 1;
  tear.position.set(side * (1.35 + 0.35 * fall), 2.15 - 2 * fall * fall, 2.52 + 0.5 * fall);
  tear.scale.setScalar(Math.min(1, fall * 5) * 1.15);
};

const poseEye = ({ side, dot, cover, arch }, now, { blink, gaze, aside }) => {
  dot.position.set(-side * 0.17 + aside, gaze, 0.93 - 0.35 * gaze * gaze);
  dot.rotation.set(-gaze, -side * 0.17 + aside, 0);
  dot.scale.set(now.pupil, now.pupil, 1);
  cover.rotation.set(-0.72 + 1.5 * Math.max(now.lid, blink), 0, side * now.tilt * 0.45);
  arch.position.set(side * (EYE.x + 0.04), EYE.y + 1.06 + now.lift * 0.5, EYE.z + 0.52);
  arch.rotation.set(-0.35, 0, side * now.tilt);
};

const poseMouths = (looks, goal, t) => {
  for (let i = 0; i < looks.length; i++) looks[i].visible = i === goal.mouth;
  looks[1].scale.setScalar(1 + 0.1 * Math.sin(t * 13));
  looks[0].scale.set(1.3, 1.45 + 0.16 * Math.sin(t * 2.6), 1.2);
};

export const buildHead = () => {
  const group = new THREE.Group();
  const body = new THREE.Group();
  const looks = mouths();
  const eyes = [-1, 1].map(side => {
    const eye = buildEye(side);
    body.add(eye.hinge, eye.arch, eye.tear);
    return eye;
  });
  const now = { ...MOODS.vred };
  const glance = { blink: 0, gaze: 0, aside: 0 };
  body.add(face(), ...looks);
  for (const mouth of looks) {
    mouth.position.set(0, 1.42, 2.62);
    mouth.rotation.x = -0.1;
  }
  group.add(body);
  let up = 0;
  let goal = MOODS.vred;
  let fresh = true;

  return {
    group,
    set(rise, mood = 'vred') {
      up = rise;
      goal = MOODS[mood] || MOODS.vred;
    },
    update(t, dt) {
      group.visible = up > 0.005;
      if (!group.visible) {
        fresh = true;
        return;
      }
      const ease = fresh ? 1 : Math.min(1, (dt || 0.016) * 7);
      const sad = goal === MOODS.trist;
      fresh = false;
      easeMood(now, goal, ease);
      group.position.y = -6.4 * (1 - up) + 0.1 * Math.sin(t * 1.5) * up;
      poseBody(body, now, goal, t);
      glance.blink = t % 4.3 < 0.13 && goal !== MOODS.forskraekket ? 1 : 0;
      glance.gaze = sad ? -0.2 : 0.02;
      glance.aside = 0.12 * Math.sin(t * 0.7);
      for (let i = 0; i < 2; i++) {
        const { side, tear } = eyes[i];
        poseEye(eyes[i], now, glance);
        tear.visible = sad;
        if (sad) shedTear(tear, side, i * 0.47, t);
      }
      poseMouths(looks, goal, t);
    },
  };
};
