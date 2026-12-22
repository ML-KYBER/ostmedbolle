import * as THREE from '../../assets/three/three.module.min.js';
import { angleTo } from './motion.js';

const ease = (dt, time) => 1 - Math.exp(-dt / time);
const lerp = THREE.MathUtils.lerp;
const radians = THREE.MathUtils.degToRad;

export const LENS = { flat: 8.5, wide: 46, tall: 60, glass: 15 };

export const createView = camera => {
  const eye = new THREE.Vector3(),
    aim = new THREE.Vector3(),
    glass = { on: 0, wanted: false, yaw: 0, pitch: 0 },
    free = { yaw: 0, wanted: 0, rest: 0 },
    middle = { x: 0, z: 0 },
    shot = {
      on: 0,
      wanted: false,
      eye: new THREE.Vector3(),
      aim: new THREE.Vector3(),
      lens: 40,
      pace: 0.6,
    };
  let heading = 0,
    swing = 1,
    boost = 0,
    height = 0,
    settled = false,
    calm = false;

  const tall = () => camera.aspect < 0.8;
  const low = () => camera.aspect > 1.9;

  const chase = (boat, share) => {
    const upright = tall(),
      wide = upright ? LENS.tall : LENS.wide,
      back = (upright ? 9.6 : 8.4) + (calm ? 0.8 : 0) + boost * 0.9,
      up = upright ? 5.1 : low() ? 3.5 : 3.9,
      lens = Math.exp(lerp(Math.log(LENS.flat), Math.log(wide), share)),
      half = lerp(upright ? 5.3 : 4.5, back * Math.tan(radians(wide / 2)), share),
      reach = half / Math.tan(radians(lens / 2)),
      side = ((1 - share) * Math.PI) / 2,
      turn = heading + free.yaw * share,
      fx = -Math.sin(turn),
      fz = -Math.cos(turn),
      along = -Math.cos(side) * reach - (1 - share) * (upright ? 0.25 : 3),
      across = Math.sin(side) * reach + 0.5 * share;
    eye.set(
      boat.x + fx * along - fz * across,
      lerp(2.4, up + height, share),
      boat.z + fz * along + fx * across,
    );
    const ahead = lerp(upright ? -0.25 : -3, upright ? 5.5 : 7, upright ? share ** 3 : share);
    aim.set(
      boat.x + fx * ahead,
      lerp(upright ? 2.9 : 3.24, (upright ? 1 : 1.75) + height, share),
      boat.z + fz * ahead,
    );
    return lens;
  };

  return {
    get heading() {
      return heading;
    },
    get swing() {
      return swing;
    },
    inWay(x, z) {
      if (swing > 0.85) return false;
      const dx = middle.x - eye.x,
        dz = middle.z - eye.z,
        long = Math.hypot(dx, dz) || 1,
        along = ((x - eye.x) * dx + (z - eye.z) * dz) / long;
      return along > -20 && along < long - 2.4;
    },
    glass,
    setSwing(share) {
      swing = share;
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
      free.wanted = THREE.MathUtils.clamp(free.wanted + by, -2.9, 2.9);
      free.rest = 2.6;
    },
    lookThrough(on, yaw) {
      glass.wanted = on;
      if (!on) return;
      glass.yaw = yaw ?? heading;
      glass.pitch = -0.02;
    },
    aimGlass(yaw, pitch) {
      glass.yaw += yaw;
      glass.pitch = THREE.MathUtils.clamp(glass.pitch + pitch, -0.3, 0.75);
    },
    update(dt, boat) {
      middle.x = boat.x;
      middle.z = boat.z;
      heading += angleTo(heading, boat.heading) * (settled ? ease(dt, 0.5) : 1);
      boost += ((calm ? 0 : boat.surf) - boost) * ease(dt, 0.5);
      height += (boat.y * (calm ? 0.1 : 0.35) - height) * (settled ? ease(dt, 0.45) : 1);
      settled = true;
      free.rest -= dt;
      if (free.rest <= 0 && boat.speed > 1) free.wanted *= 1 - ease(dt, 0.9);
      free.yaw += (free.wanted - free.yaw) * ease(dt, 0.14);
      glass.on += ((glass.wanted ? 1 : 0) - glass.on) * ease(dt, 0.12);

      let lens = chase(boat, swing);
      if (glass.on > 0.004) {
        const share = glass.on * glass.on * (3 - 2 * glass.on),
          cos = Math.cos(glass.pitch),
          gx = -Math.sin(glass.yaw) * cos,
          gz = -Math.cos(glass.yaw) * cos,
          y = 2.5 + height;
        eye.lerp(new THREE.Vector3(boat.x + gx * 1.2, y, boat.z + gz * 1.2), share);
        aim.lerp(
          new THREE.Vector3(boat.x + gx * 60, y + Math.sin(glass.pitch) * 60, boat.z + gz * 60),
          share,
        );
        lens = Math.exp(lerp(Math.log(lens), Math.log(tall() ? 19 : LENS.glass), share));
      }
      shot.on += ((shot.wanted ? 1 : 0) - shot.on) * ease(dt, shot.pace);
      if (shot.on > 0.002) {
        eye.lerp(shot.eye, shot.on);
        aim.lerp(shot.aim, shot.on);
        lens = Math.exp(lerp(Math.log(lens), Math.log(shot.lens * (tall() ? 1.3 : 1)), shot.on));
      }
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
