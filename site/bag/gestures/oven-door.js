import { CHINA, onTop, solid } from './prop-parts.js';

const GLASS = [221, 239, 248];
const RAIL = [195, 200, 210];
const OPEN_ANGLE = 1.2;

export const createDoor = (stage, hinge) => {
  const { THREE, scene } = stage.three,
    group = new THREE.Group(),
    width = 1.72,
    height = 1.32;
  group.name = 'oven-door';
  group.position.set(hinge.x, hinge.y, 0.2);
  const paneGeometry = new THREE.BoxGeometry(width, height, 0.03);
  paneGeometry.translate(0, height / 2, 0);
  const pane = solid(stage, paneGeometry, GLASS, false);
  pane.material.transparent = true;
  pane.material.opacity = 0.1;
  pane.material.depthWrite = false;
  const topRail = solid(stage, new THREE.BoxGeometry(width, 0.09, 0.07), RAIL);
  topRail.position.y = height - 0.045;
  const bottomRail = solid(stage, new THREE.BoxGeometry(width, 0.07, 0.07), RAIL);
  bottomRail.position.y = 0.035;
  const handle = solid(stage, new THREE.BoxGeometry(0.7, 0.05, 0.08), CHINA);
  handle.position.y = height - 0.12;
  group.add(pane, topRail, bottomRail, handle);
  onTop(stage, group);
  scene.add(group);

  return {
    group,
    set: amount => {
      group.rotation.x = amount * OPEN_ANGLE;
    },
    dispose: () => {
      group.traverse(item => {
        if (!item.isMesh) return;
        item.geometry.dispose();
        if (!item.userData.hull) item.material.dispose();
      });
      group.removeFromParent();
    },
  };
};
