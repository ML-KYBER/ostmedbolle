import * as THREE from '../../assets/three/three.module.min.js';
import { LAYERS } from './toon-kit.js';

const IRON = [195, 200, 210];
const CHINA = [255, 249, 238];
const ORANGE = [255, 99, 44];
const TRAY = { width: 1.58, depth: 0.86, height: 0.035 };
const PLATE = { radius: 0.9, height: 0.07, well: 0.03 };

export const createProps = (kit, anchors) => {
  const trayGeometry = new THREE.BoxGeometry(TRAY.width, TRAY.height, TRAY.depth);
  trayGeometry.translate(0, TRAY.height / 2, 0);
  const tray = kit.outline(new THREE.Mesh(trayGeometry, kit.toon(IRON)));
  tray.name = 'tray-mesh';
  anchors.tray.add(tray);

  const profile = [
    [0, 0],
    [0.66, 0],
    [1, 0.05],
    [0.985, PLATE.height],
    [0.8, 0.058],
    [0.56, PLATE.well],
    [0, PLATE.well],
  ].map(([x, y]) => new THREE.Vector2(x * PLATE.radius, y));
  const plateGeometry = new THREE.LatheGeometry(profile, 44);
  plateGeometry.computeVertexNormals();
  const plate = kit.outline(new THREE.Mesh(plateGeometry, kit.toon(CHINA)));
  plate.name = 'plate-mesh';
  const bandGeometry = new THREE.RingGeometry(PLATE.radius * 0.84, PLATE.radius * 0.9, 44);
  bandGeometry.rotateX(-Math.PI / 2);
  const band = new THREE.Mesh(bandGeometry, kit.toon(ORANGE));
  band.position.y = 0.066;
  plate.add(band);
  const plateShadow = kit.shadow(PLATE.radius * 1.02, PLATE.radius * 0.98);
  plateShadow.renderOrder = LAYERS.prop * 2 - 1;
  anchors.plate.add(kit.layer(plate, LAYERS.prop), plateShadow);
  kit.layer(tray, LAYERS.prop);
  kit.track(trayGeometry, plateGeometry, bandGeometry);

  return {
    tray,
    plate,
    lift: { tray: TRAY.height, plate: PLATE.well },
    dispose: () => {
      tray.removeFromParent();
      plate.removeFromParent();
    },
  };
};
