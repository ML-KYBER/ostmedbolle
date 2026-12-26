import * as THREE from '../../assets/three/three.module.min.js';
import { clamp } from '../../assets/js/core/numbers.js';
import { watchCameraInput } from './camera-input.js';

const MIN_DISTANCE = 3;
const MAX_DISTANCE = 700;
const MIN_PHI = 0.12;
const MAX_PHI = Math.PI - 0.12;
const OVERVIEW_PHI = 1.15;
const PORTRAIT_PHI = 0.55;
const OVERVIEW_THETA = Math.PI / 2;
const PLANET_PHI = 1.25;
const EASE_RATE = 3.2;
const MAX_PAN = 260;
const SETTLE = 0.0004;
const SUNWARD = Math.PI - 0.8;

const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const nearestTurn = (from, to) => from + wrapAngle(to - from);
const overviewPhi = portrait => (portrait ? PORTRAIT_PHI : OVERVIEW_PHI);

const createPose = () => ({
  target: new THREE.Vector3(),
  theta: OVERVIEW_THETA,
  phi: OVERVIEW_PHI,
  distance: 150,
});

const copyPose = (to, from) => {
  to.target.copy(from.target);
  to.theta = from.theta;
  to.phi = from.phi;
  to.distance = from.distance;
};

const isMoving = (pose, goal) =>
  pose.target.distanceToSquared(goal.target) > 1e-4 ||
  Math.abs(goal.theta - pose.theta) > SETTLE ||
  Math.abs(goal.phi - pose.phi) > SETTLE ||
  Math.abs(Math.log(goal.distance / pose.distance)) > SETTLE;

const movePose = (pose, goal, share) => {
  pose.target.lerp(goal.target, share);
  pose.theta += (goal.theta - pose.theta) * share;
  pose.phi += (goal.phi - pose.phi) * share;
  pose.distance = Math.exp(
    Math.log(pose.distance) + (Math.log(goal.distance) - Math.log(pose.distance)) * share,
  );
};

const placeCamera = (camera, { target, theta, phi, distance }) => {
  const sin = Math.sin(phi);
  camera.position.set(
    target.x + distance * sin * Math.cos(theta),
    target.y + distance * Math.cos(phi),
    target.z + distance * sin * Math.sin(theta),
  );
  camera.lookAt(target);
};

const shiftTarget = (target, by) => {
  target.add(by);
  if (target.length() > MAX_PAN) target.setLength(MAX_PAN);
};

const createHandControls = ({ camera, element, pose, goal, onMove }) => {
  const pan = new THREE.Vector3();
  return {
    turn: (theta, phi) => {
      goal.theta += theta;
      goal.phi = clamp(goal.phi + phi, MIN_PHI, MAX_PHI);
      onMove();
    },
    zoom: factor => {
      goal.distance = clamp(goal.distance * factor, MIN_DISTANCE, MAX_DISTANCE);
      onMove();
    },
    panBy: (dx, dy) => {
      const unit =
        (2 * pose.distance * Math.tan((camera.fov * Math.PI) / 360)) / element.clientHeight;
      pan.set(-dx * unit, dy * unit, 0).applyQuaternion(camera.quaternion);
      shiftTarget(goal.target, pan);
      shiftTarget(pose.target, pan);
      onMove();
    },
  };
};

export const createCameraControls = ({ camera, element, still, onMove, ...input }) => {
  const pose = createPose();
  const goal = createPose();
  const followed = new THREE.Vector3();
  const step = new THREE.Vector3();
  let following = false;

  const snapWhenStill = () => {
    if (still) copyPose(pose, goal);
  };

  const flyTo = (point, distance) => {
    goal.target.copy(point);
    followed.copy(point);
    following = true;
    goal.distance = clamp(distance, MIN_DISTANCE, MAX_DISTANCE);
    goal.phi = PLANET_PHI;
    goal.theta = nearestTurn(pose.theta, Math.atan2(point.z, point.x) + SUNWARD);
    snapWhenStill();
  };

  const follow = point => {
    if (!following) return;
    step.copy(point).sub(followed);
    followed.copy(point);
    goal.target.add(step);
    pose.target.add(step);
  };

  const stopFollowing = () => {
    following = false;
  };

  const overview = (distance, portrait) => {
    stopFollowing();
    goal.target.set(0, 0, 0);
    goal.distance = clamp(distance, MIN_DISTANCE, MAX_DISTANCE);
    goal.phi = overviewPhi(portrait);
    goal.theta = nearestTurn(pose.theta, OVERVIEW_THETA);
    snapWhenStill();
  };

  const restore = view => {
    stopFollowing();
    copyPose(goal, view);
    goal.theta = nearestTurn(pose.theta, view.theta);
    snapWhenStill();
  };

  const start = (distance, portrait) => {
    goal.distance = distance;
    goal.phi = overviewPhi(portrait);
    pose.distance = still ? distance : distance * 1.9;
    pose.theta = still ? OVERVIEW_THETA : OVERVIEW_THETA + 0.9;
    pose.phi = still ? goal.phi : 0.8;
    placeCamera(camera, pose);
  };

  const update = dt => {
    if (isMoving(pose, goal)) movePose(pose, goal, still ? 1 : 1 - Math.exp(-dt * EASE_RATE));
    placeCamera(camera, pose);
  };

  watchCameraInput({
    element,
    ...createHandControls({ camera, element, pose, goal, onMove }),
    ...input,
  });

  return {
    start,
    update,
    flyTo,
    follow,
    stopFollowing,
    overview,
    restore,
    snapshot: () => ({ ...goal, target: goal.target.clone() }),
    moving: () => isMoving(pose, goal),
    distance: () => pose.distance,
  };
};
