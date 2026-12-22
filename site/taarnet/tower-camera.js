import { NICHES_PER_TURN } from './tower-layout.js';
import { WALK_RADIUS, polar } from './tower-measures.js';

export const OUTSIDE = { fov: 16, pitch: (13 * Math.PI) / 180, tallView: 11, wideView: 7.8 };
export const INSIDE = {
  fov: 70,
  tallFov: 90,
  across: 0.6,
  behind: 1.7,
  ahead: -1.2,
  eye: 1.2,
  radius: 2.28,
  aimRadius: 1.9,
  aimLift: 0.5,
};

export const CLOSE = {
  bunUnits: 0.51,
  minBun: 96,
  share: 0.19,
  above: 1.45,
  ground: 0.1,
  tall: { top: 84, margin: 8, lowest: 0.76 },
  low: { top: 58, margin: 6, lowest: 0.7 },
  lowBelow: 520,
};

const SLOT_ANGLE = (Math.PI * 2) / NICHES_PER_TURN;

const closeFrame = (width, height) => {
  const { top, margin, lowest } = height < CLOSE.lowBelow ? CLOSE.low : CLOSE.tall,
    wanted = Math.max(CLOSE.minBun, CLOSE.share * Math.min(width, height)) / CLOSE.bunUnits,
    room = height * lowest - top - margin,
    unit = Math.min(wanted, room / (CLOSE.above + CLOSE.ground)),
    centre = (top + height * lowest) / 2,
    feet = centre + ((CLOSE.above - CLOSE.ground) / 2) * unit;
  return { view: height / unit, feet: feet / height };
};

export const createRig = camera => {
  let width = 1,
    height = 1,
    inside = false,
    far = { view: OUTSIDE.tallView, feet: 0.6 },
    view = OUTSIDE.tallView,
    feet = 0.6,
    zoom = 0,
    rise = { behind: 0, ahead: 0 },
    drift = { across: 0, up: 0 };

  const outside = () => {
    const aspect = width / height;
    const farView = Math.min(OUTSIDE.tallView, Math.max(OUTSIDE.wideView, 5.1 / aspect)),
      farFeet = aspect < 0.8 ? 0.6 : 0.62,
      near = closeFrame(width, height);
    view = farView * Math.pow(near.view / farView, zoom);
    feet = farFeet + (near.feet - farFeet) * zoom;
    far = { view: farView, feet: farFeet };
    const up = [0, Math.cos(OUTSIDE.pitch), -Math.sin(OUTSIDE.pitch)],
      back = [0, Math.sin(OUTSIDE.pitch), Math.cos(OUTSIDE.pitch)],
      lift = (feet - 0.5) * view,
      centre = [0, up[1] * lift, WALK_RADIUS + up[2] * lift],
      distance = view / (2 * Math.tan((OUTSIDE.fov * Math.PI) / 360));
    camera.fov = OUTSIDE.fov;
    camera.near = Math.max(1, distance - 16);
    camera.far = distance + 240;
    camera.position.set(
      centre[0] + back[0] * distance,
      centre[1] + back[1] * distance,
      centre[2] + back[2] * distance,
    );
    camera.up.set(0, 1, 0);
    camera.lookAt(centre[0], centre[1], centre[2]);
  };

  const chase = () => {
    const eye = polar(
        INSIDE.radius + drift.across,
        INSIDE.behind * SLOT_ANGLE,
        rise.behind + INSIDE.eye + drift.up,
      ),
      aim = polar(
        INSIDE.aimRadius + drift.across,
        INSIDE.ahead * SLOT_ANGLE,
        rise.ahead + INSIDE.aimLift,
      );
    camera.fov = Math.min(
      INSIDE.tallFov,
      Math.max(INSIDE.fov, (Math.atan(Math.tan(INSIDE.across) / (width / height)) * 360) / Math.PI),
    );
    camera.near = 0.06;
    camera.far = 400;
    camera.position.set(eye[0], eye[1], eye[2]);
    camera.up.set(0, 1, 0);
    camera.lookAt(aim[0], aim[1], aim[2]);
  };

  const apply = () => {
    camera.aspect = width / height;
    if (inside) chase();
    else outside();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  };

  return {
    resize: (w, h) => {
      width = w;
      height = h;
      apply();
    },
    setInside: on => {
      inside = on;
      apply();
    },
    setRise: (behind, ahead) => {
      rise = { behind, ahead };
      if (inside) apply();
    },
    setZoom: value => {
      zoom = value;
      if (!inside) apply();
    },
    setDrift: (across, up) => {
      drift = { across, up };
      if (inside) apply();
    },
    get zoom() {
      return zoom;
    },
    get far() {
      return far;
    },
    get inside() {
      return inside;
    },
    get view() {
      return view;
    },
    get feet() {
      return feet;
    },
    get size() {
      return { width, height };
    },
  };
};
