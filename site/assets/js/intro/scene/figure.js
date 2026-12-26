import { clamp } from '../../core/numbers.js';
import { smooth } from '../../core/easing.js';
import * as THREE from '../../../three/three.module.min.js';
import { GLTFLoader } from '../../../three/GLTFLoader.js';
import { FOREARM, HEAD, LEFTARM, LEFTLEG, RIGHTLEG, UPPERARM } from './figure-parts.js';

const JOINTS = {
  shoulder: [0.06, 0.25, 0.19],
  elbow: [0.16, 0.12, 0.21],
  leftArm: [-0.2, 0.24, -0.1],
  leftLeg: [-0.25, -0.2, 0.05],
  rightLeg: [0.11, -0.18, 0.12],
  head: [-0.05, 0.32, -0.02],
};

const BRAND_COLORS = {
  mat21: 0xfff6e0,
  mat15: 0xfbe7c6,
  mat16: 0xd9a066,
  mat5: 0xff632c,
  mat17: 0x2b1d14,
  mat23: 0x24170f,
  mat18: 0xffb43f,
  mat13: 0xe0501d,
};

const paint = material => {
  if (BRAND_COLORS[material.name] !== undefined) material.color.setHex(BRAND_COLORS[material.name]);
  material.envMapIntensity = 0.6;
  if (material.name === 'mat23') {
    material.color.setHex(0x2a1d12);
    material.roughness = 0.1;
    material.metalness = 0.9;
    material.envMapIntensity = 2.2;
  }
  material.transparent = true;
  material.opacity = 0;
};

const materialsOf = model => {
  const materials = new Set();
  model.traverse(node => {
    if (node.isMesh && node.material)
      for (const part of [node.material].flat()) materials.add(part);
  });
  return [...materials];
};

const centred = model => {
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  model.position.sub(box.getCenter(new THREE.Vector3()));
  const wrapper = new THREE.Group();
  wrapper.add(model);
  wrapper.scale.setScalar(2.6 / (size.y || 1));
  return wrapper;
};

const joinLimbs = (model, limbs) => {
  model.updateMatrixWorld(true);
  for (const [name, position] of Object.entries(JOINTS)) {
    limbs[name] = new THREE.Group();
    limbs[name].position.set(...position);
    model.add(limbs[name]);
  }
  model.updateMatrixWorld(true);
  const attach = (limb, names) => {
    for (const name of names) {
      const part = model.getObjectByName(name);
      if (part) limb.attach(part);
    }
  };
  attach(limbs.elbow, FOREARM);
  attach(limbs.shoulder, UPPERARM);
  limbs.shoulder.attach(limbs.elbow);
  attach(limbs.leftArm, LEFTARM);
  attach(limbs.leftLeg, LEFTLEG);
  attach(limbs.rightLeg, RIGHTLEG);
  attach(limbs.head, HEAD);
};

export const createFigure = () => {
  const holder = new THREE.Group();
  const limbs = {};
  let materials = [];
  let bornAt = -1;
  let isSolid = false;

  const dress = ({ scene: model }) => {
    holder.add(centred(model));
    materials = materialsOf(model);
    materials.forEach(paint);
    joinLimbs(model, limbs);
    bornAt = performance.now();
  };

  const setOpacity = opacity => {
    for (const material of materials) material.opacity = opacity;
    if (opacity < 1) return;
    isSolid = true;
    for (const material of materials) {
      material.transparent = false;
      material.needsUpdate = true;
    }
  };

  return {
    parts: [holder],
    holder,
    limbs,
    get isBorn() {
      return bornAt >= 0;
    },
    get bornAt() {
      return bornAt;
    },
    load: source =>
      new Promise((resolve, reject) => {
        const loader = new GLTFLoader();
        const onLoaded = gltf => {
          dress(gltf);
          resolve();
        };
        Promise.resolve(source).then(
          file =>
            typeof file === 'string'
              ? loader.load(file, onLoaded, undefined, reject)
              : loader.parse(file, '', onLoaded, reject),
          reject,
        );
      }),
    appear: now => {
      if (bornAt > 0 && !isSolid) setOpacity(smooth(clamp((now - bornAt) / 1400)));
    },
  };
};
