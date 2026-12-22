import * as THREE from '../assets/three/three.module.min.js';
import { UNIT, VIEWS, ZONES } from './set-plan.js';
import { zoneOrder } from './stage-views.js';

export const createPointer = ({ root, scene, camera, bun, carrier, state }) => {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const scale = () => state.size.width / state.frame.width;
  const toSet = (clientX, clientY, bounds) => ({
    x: state.frame.x + (clientX - bounds.left) / scale(),
    y: state.frame.y + (clientY - bounds.top) / scale(),
  });

  const screenOf = name => {
    const bounds = root.getBoundingClientRect(),
      frame = state.frame;
    let zone = ZONES[name];
    if (name === 'bun') {
      const form = bun.userData.form,
        reach = (form ? form.radius : 0.66) * UNIT,
        tall = (form ? form.height : 0.6) * UNIT,
        x = carrier.position.x * UNIT,
        y = -carrier.position.y * UNIT,
        slope = Math.sin(carrier.rotation.x),
        rise = Math.cos(carrier.rotation.x);
      zone = {
        x: x - reach,
        y: y - tall * rise - reach * slope,
        width: reach * 2,
        height: tall * rise + reach * slope * 2,
      };
    }
    if (!zone) return null;
    const k = scale();
    return {
      x: bounds.left + (zone.x - frame.x) * k,
      y: bounds.top + (zone.y - frame.y) * k,
      width: zone.width * k,
      height: zone.height * k,
    };
  };

  const pointAt = (clientX, clientY) => {
    const bounds = root.getBoundingClientRect(),
      at = toSet(clientX, clientY, bounds),
      parts = bun.userData.parts,
      solid = [parts.cheese, parts.bottom, parts.lid, parts.whole].filter(mesh => {
        for (let item = mesh; item && item !== scene; item = item.parent)
          if (!item.visible) return false;
        return true;
      });
    pointer.set(
      ((clientX - bounds.left) / state.size.width) * 2 - 1,
      -((clientY - bounds.top) / state.size.height) * 2 + 1,
    );
    scene.updateMatrixWorld();
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(solid, false)[0];
    if (hit) {
      const spot = bun.worldToLocal(hit.point.clone()),
        reach = bun.userData.face?.radius ?? 0.66;
      return {
        name: 'bun',
        part: hit.object.name,
        x: at.x,
        y: at.y,
        local: { x: spot.x / reach, y: spot.z / reach, height: spot.y },
      };
    }
    for (const name of zoneOrder(VIEWS[state.viewName].page)) {
      const zone = ZONES[name];
      if (
        at.x >= zone.x &&
        at.x <= zone.x + zone.width &&
        at.y >= zone.y &&
        at.y <= zone.y + zone.height
      )
        return {
          name,
          part: null,
          x: at.x,
          y: at.y,
          local: { x: (at.x - zone.x) / zone.width, y: (at.y - zone.y) / zone.height },
        };
    }
    return { name: null, part: null, x: at.x, y: at.y, local: null };
  };

  return { screenOf, pointAt, scale };
};
