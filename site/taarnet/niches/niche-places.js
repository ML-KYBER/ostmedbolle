import * as THREE from '../../assets/three/three.module.min.js';
import { bunMeasures } from '../buns/niche-bun.js';
import { NICHES_PER_TURN } from '../scene/layout.js';
import { CORE_RADIUS, NICHE, TOP_BUN_HEIGHT, TOP_BUN_SCALE, polar } from '../scene/measures.js';
import { nicheFrame } from '../scene/niches.js';

const SLOT_ANGLE = (Math.PI * 2) / NICHES_PER_TURN;
const POOL_REACH = 20;
const FACING_LIMIT = 1.95;
const INSIDE_BEHIND = 15;
const INSIDE_AHEAD = 5;
const EDGE = 20;
const REACH_PIXELS = 26;
const REACH_SHARE = 0.42;

const wrapped = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

export const createPlaces = (tower, layout, rig, camera, progressNow) => {
  const count = tower.niches.length,
    last = count - 1,
    topHeight = layout.at(layout.topSlot).y,
    spot = new THREE.Vector3(),
    seen = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    upAxis = new THREE.Vector3(0, 1, 0),
    one = new THREE.Vector3(1, 1, 1),
    isTop = index => index === last;

  const frameOf = (index, target) => {
    if (isTop(index)) {
      const { angle } = layout.at(layout.slotOf(index));
      return target.compose(
        spot.set(0, topHeight + TOP_BUN_HEIGHT, 0),
        turn.setFromAxisAngle(upAxis, angle),
        one,
      );
    }
    const { angle, y } = nicheFrame(layout, index);
    return target.compose(
      spot.fromArray(polar(CORE_RADIUS + NICHE.bunOut, angle, y)),
      turn.setFromAxisAngle(upAxis, angle),
      one,
    );
  };

  const inReach = index => {
    if (index < 0 || index >= count) return false;
    const away = layout.slotOf(index) - progressNow();
    if (rig.inside) return away > -INSIDE_BEHIND && away < INSIDE_AHEAD;
    if (Math.abs(away) > POOL_REACH) return false;
    return isTop(index) || Math.abs(wrapped(away * SLOT_ANGLE)) < FACING_LIMIT;
  };

  const liveIndices = () => {
    const live = [],
      centre = Math.round(progressNow());
    for (let slot = centre - POOL_REACH; slot <= centre + POOL_REACH; slot++) {
      const index = layout.indexAt(slot);
      if (inReach(index)) live.push(index);
    }
    return live;
  };

  const worldOf = index => {
    const { angle, y } = layout.at(progressNow()),
      rise = bunMeasures(tower.niches[index].sculpture).total / 2;
    if (isTop(index)) return spot.set(0, topHeight + TOP_BUN_HEIGHT + rise * TOP_BUN_SCALE - y, 0);
    const niche = nicheFrame(layout, index);
    return spot.fromArray(
      polar(CORE_RADIUS + NICHE.bunOut, niche.angle - angle, niche.y + rise - y),
    );
  };

  const screenOf = index => {
    if (index < 0 || index >= count) return { x: 0, y: 0, scale: 0, visible: false };
    const { width, height } = rig.size,
      point = worldOf(index),
      depth = -seen.copy(point).applyMatrix4(camera.matrixWorldInverse).z;
    point.project(camera);
    const x = ((point.x + 1) / 2) * width,
      y = ((1 - point.y) / 2) * height;
    return {
      x,
      y,
      scale: height / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(depth, 0.01)),
      visible:
        inReach(index) &&
        depth > 0 &&
        x > -EDGE &&
        x < width + EDGE &&
        y > -EDGE &&
        y < height + EDGE,
    };
  };

  const nicheNear = (x, y) => {
    let best = -1,
      nearest = Infinity;
    for (const index of liveIndices()) {
      const at = screenOf(index),
        away = Math.hypot(at.x - x, at.y - y);
      if (at.visible && away < Math.max(REACH_PIXELS, at.scale * REACH_SHARE) && away < nearest) {
        nearest = away;
        best = index;
      }
    }
    return best;
  };

  return { isTop, frameOf, inReach, liveIndices, screenOf, nicheNear };
};
