import * as THREE from '../../assets/three/three.module.min.js';
import { smooth } from '../../assets/js/core/easing.js';
import { createAside } from './aside.js';
import { ease } from './easing.js';
import { angleTo } from './motion.js';
import { waysRound } from './ways-round.js';

const { clamp, degToRad: radians, lerp } = THREE.MathUtils;

export const LENS = { flat: 8.5, wide: 46, tall: 60, glass: 15 };
const ISLAND = {
  wide: { half: 4.5, ahead: -3, aim: 3.24 },
  tall: { half: 5.3, ahead: -0.25, aim: 2.9 },
};

const QUARTER = Math.PI / 2;

const zoom = (from, to, share) => Math.exp(lerp(Math.log(from), Math.log(to), share));

export const createView = (camera, shore) => {
  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const glass = { on: 0, wanted: false, yaw: 0, pitch: 0 };
  const free = { yaw: 0, wanted: 0, rest: 0 };
  const middle = { x: 0, z: 0 };
  const spot = new THREE.Vector3();
  const shot = {
    on: 0,
    wanted: false,
    eye: new THREE.Vector3(),
    aim: new THREE.Vector3(),
    lens: 40,
    pace: 0.6,
  };
  const aside = createAside(shore);
  let heading = 0;
  let swing = 1;
  let sideOn = null;
  let round = null;
  let boost = 0;
  let height = 0;
  let settled = false;
  let calm = false;

  const tall = () => camera.aspect < 0.8;
  const eyeHeight = upright => {
    if (upright) return 5.1;
    return camera.aspect > 1.9 ? 3.5 : 3.9;
  };

  const reachBack = () => (tall() ? 9.6 : 8.4) + (calm ? 0.8 : 0) + boost * 0.9;

  const chase = (boat, share) => {
    const upright = tall();
    const from = sideOn ?? ISLAND[upright ? 'tall' : 'wide'];
    const wide = upright ? LENS.tall : LENS.wide;
    const back = reachBack();
    const up = eyeHeight(upright);
    const lens = zoom(LENS.flat, wide, share);
    const half = lerp(from.half, back * Math.tan(radians(wide / 2)), share);
    const reach = half / Math.tan(radians(lens / 2));
    const side = (1 - share) * QUARTER;
    const own = heading + (free.yaw + aside.off) * share;
    const turn = round && share < 1 ? round(share) : own;
    const fx = -Math.sin(turn);
    const fz = -Math.cos(turn);
    const along = -Math.cos(side) * reach + (1 - share) * from.ahead;
    const across = Math.sin(side) * reach + 0.5 * share;
    eye.set(
      boat.x + fx * along - fz * across,
      lerp(2.4, up + height, share),
      boat.z + fz * along + fx * across,
    );
    const ahead = lerp(from.ahead, upright ? 5.5 : 7, upright ? share ** 3 : share);
    aim.set(
      boat.x + fx * ahead,
      lerp(from.aim, (upright ? 1 : 1.75) + height, share),
      boat.z + fz * ahead,
    );
    return lens;
  };

  /** How often the camera stands on land when it swings to a berth this way round. */
  const ashore = (way, berth) => {
    round = way;
    let count = 0;
    for (let share = 0.05; share < 1; share += 0.05) {
      chase({ x: lerp(berth.x, middle.x, share), z: lerp(berth.z, middle.z, share) }, share);
      if (shore.at(eye.x, eye.z) < 1) count++;
    }
    return count;
  };

  const throughGlass = (boat, lens) => {
    const share = smooth(glass.on);
    const flat = Math.cos(glass.pitch);
    const fx = -Math.sin(glass.yaw) * flat;
    const fz = -Math.cos(glass.yaw) * flat;
    const y = 2.5 + height;
    eye.lerp(spot.set(boat.x + fx * 1.2, y, boat.z + fz * 1.2), share);
    spot.set(boat.x + fx * 60, y + Math.sin(glass.pitch) * 60, boat.z + fz * 60);
    aim.lerp(spot, share);
    return zoom(lens, tall() ? 19 : LENS.glass, share);
  };

  const towardsShot = lens => {
    eye.lerp(shot.eye, shot.on);
    aim.lerp(shot.aim, shot.on);
    return zoom(lens, shot.lens * (tall() ? 1.3 : 1), shot.on);
  };

  return {
    /** The way it looks, which is where the boat heads unless it has to stand aside. */
    get heading() {
      return heading + aside.off;
    },
    get swing() {
      return swing;
    },
    inWay(x, z) {
      if (swing > 0.85) return false;
      const dx = middle.x - eye.x;
      const dz = middle.z - eye.z;
      const long = Math.hypot(dx, dz) || 1;
      const along = ((x - eye.x) * dx + (z - eye.z) * dz) / long;
      return along > -20 && along < long - 2.4;
    },
    glass,
    setSwing(share) {
      swing = share;
    },
    /**
     * What it shows from the side: the quay's own picture, or that of an island. With a berth it
     * swings there from where it stands, whichever way the boat turns on its way in.
     */
    setSideOn(picture, berth) {
      sideOn = picture;
      const [near, far] = berth ? waysRound(berth, heading + free.yaw + aside.off) : [];
      round = berth && ashore(far, berth) < ashore(near, berth) ? far : near;
    },
    setCalm(on) {
      calm = on;
    },
    snap(boat) {
      heading = boat.heading;
      free.yaw = free.wanted = 0;
      shot.on = 0;
      shot.wanted = false;
      settled = false;
    },
    setShot(next) {
      shot.wanted = Boolean(next);
      if (!next) return;
      shot.eye.set(...next.eye);
      shot.aim.set(...next.aim);
      shot.lens = next.lens ?? 40;
      shot.pace = next.pace ?? 0.6;
    },
    turnFree(by) {
      free.wanted = clamp(free.wanted + by, -2.9, 2.9);
      free.rest = 2.6;
    },
    lookThrough(on, yaw) {
      glass.wanted = on;
      if (!on) return;
      glass.yaw = yaw ?? heading + aside.off;
      glass.pitch = -0.02;
    },
    aimGlass(yaw, pitch) {
      glass.yaw += yaw;
      glass.pitch = clamp(glass.pitch + pitch, -0.3, 0.75);
    },
    update(dt, boat) {
      middle.x = boat.x;
      middle.z = boat.z;
      heading += angleTo(heading, boat.heading) * (settled ? ease(dt, 0.5) : 1);
      boost += ((calm ? 0 : boat.surf) - boost) * ease(dt, 0.5);
      height += (boat.y * (calm ? 0.1 : 0.35) - height) * (settled ? ease(dt, 0.45) : 1);
      aside.update(settled ? dt : Infinity, boat, heading + free.yaw, reachBack());
      settled = true;
      free.rest -= dt;
      if (free.rest <= 0 && boat.speed > 1) free.wanted *= 1 - ease(dt, 0.9);
      free.yaw += (free.wanted - free.yaw) * ease(dt, 0.14);
      glass.on += ((glass.wanted ? 1 : 0) - glass.on) * ease(dt, 0.12);

      let lens = chase(boat, swing);
      if (glass.on > 0.004) lens = throughGlass(boat, lens);
      shot.on += ((shot.wanted ? 1 : 0) - shot.on) * ease(dt, shot.pace);
      if (shot.on > 0.002) lens = towardsShot(lens);
      if (Math.abs(camera.fov - lens) > 0.001) {
        camera.fov = lens;
        camera.updateProjectionMatrix();
      }
      camera.position.copy(eye);
      camera.lookAt(aim);
      camera.updateMatrixWorld();
    },
  };
};
