import * as THREE from '../../assets/three/three.module.min.js';
import { isDone } from '../game/state.js';
import { buildShip } from '../models/boats/index.js';

const ROUTES = {
  oest: [
    [6, -44],
    [40, -92],
    [58, -150],
    [48, -214],
    [6, -238],
    [-30, -170],
    [-34, -92],
  ],
  vest: [
    [-20, -62],
    [-112, -58],
    [-160, -130],
    [-160, -196],
    [-118, -262],
    [-58, -222],
    [-38, -140],
  ],
  nord: [
    [22, -52],
    [122, -92],
    [170, -190],
    [160, -262],
    [108, -290],
    [66, -240],
    [44, -140],
  ],
};
const FLEET = [
  { ship: 'faerge', route: 'oest', after: 'fyr', start: 0.12, pace: 4.2 },
  { ship: 'faerge', route: 'oest', after: 'ost', start: 0.62, pace: 4.2 },
  { ship: 'kutter', route: 'vest', after: 'smoer', start: 0.3, pace: 4.8 },
  { ship: 'pram', route: 'nord', after: 'hvede', start: 0.45, pace: 3.6 },
];

export const createTraffic = ({ ocean, sound }) => {
  const curves = Object.fromEntries(
    Object.entries(ROUTES).map(([name, points]) => [
      name,
      new THREE.CatmullRomCurve3(
        points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
        true,
      ),
    ]),
  );
  const ships = [];
  const spot = new THREE.Vector3();
  const ahead = new THREE.Vector3();

  const launch = () => {
    for (const plan of FLEET) {
      if (!isDone(plan.after) || ships.some(ship => ship.plan === plan)) continue;
      const model = buildShip(plan.ship);
      const curve = curves[plan.route];
      const obstacle = { ax: 9999, az: 9999, bx: 9999, bz: 9999, radius: 1.7 };
      ocean.scene.add(model.group);
      ocean.motion.obstacles.push(obstacle);
      ships.push({
        plan,
        model,
        curve,
        long: curve.getLength(),
        share: plan.start,
        obstacle,
        toot: 12 + Math.random() * 20,
        answer: 0,
        x: 0,
        z: 0,
      });
    }
  };

  return {
    ships,
    launch,
    hail(from) {
      for (const ship of ships)
        if (Math.hypot(ship.x - from.x, ship.z - from.z) < 95 && ship.answer <= 0)
          ship.answer = 0.8 + Math.random() * 0.5;
    },
    nearest: from =>
      [...ships].sort(
        (a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z),
      )[0] ?? null,
    update(dt, time) {
      for (const ship of ships) {
        const { model, curve, plan, obstacle } = ship;
        const away = Math.hypot(ship.x - ocean.at.x, ship.z - ocean.at.z);
        const pace = away < 9 ? plan.pace * 0.3 : plan.pace;
        ship.share = (ship.share + (pace * dt) / ship.long) % 1;
        curve.getPointAt(ship.share, spot);
        curve.getPointAt((ship.share + 4 / ship.long) % 1, ahead);
        ship.x = spot.x;
        ship.z = spot.z;
        const heading = Math.atan2(-(ahead.x - spot.x), -(ahead.z - spot.z));
        const sin = -Math.sin(heading);
        const cos = -Math.cos(heading);
        const half = model.length * 0.36;
        Object.assign(obstacle, {
          ax: spot.x - sin * half,
          az: spot.z - cos * half,
          bx: spot.x + sin * half,
          bz: spot.z + cos * half,
        });
        model.group.visible = away < 420 && !ocean.view.inWay(spot.x, spot.z);
        if (!model.group.visible) continue;
        const bow = ocean.height(spot.x + sin * half, spot.z + cos * half);
        const stern = ocean.height(spot.x - sin * half, spot.z - cos * half);
        model.group.position.set(spot.x, (bow + stern) / 2, spot.z);
        model.group.rotation.set(
          Math.atan2(bow - stern, half * 2) * 0.6,
          heading,
          Math.sin(time * 0.9 + plan.start * 9) * 0.045,
          'YXZ',
        );
        model.update(time, dt);
        if (Math.random() < dt * 1.4 && away < 90)
          ocean.rings.add(spot.x - sin * (half + 1.2), spot.z - cos * (half + 1.2), {
            size: 2.4,
            strength: 0.7,
          });
        ship.toot -= dt;
        if (ship.answer > 0) {
          ship.answer -= dt;
          if (ship.answer <= 0) sound.play('skib', { away });
        } else if (ship.toot <= 0) {
          ship.toot = 34 + Math.random() * 30;
          if (away < 110) sound.play('skib', { away });
        }
      }
    },
  };
};
