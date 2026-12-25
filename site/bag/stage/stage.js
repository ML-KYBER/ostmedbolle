import * as THREE from '../../assets/three/three.module.min.js';
import { DEFAULTS } from '../bake/options.js';
import { createBun } from '../bun/model.js';
import { createJourney } from './journey.js';
import { createLens } from './lens.js';
import { createLoop } from './loop.js';
import { createPlatePicture } from './plate-picture.js';
import { createProps } from './props.js';
import { createScreen } from './screen.js';
import { createAnchors, createSeats } from './seats.js';
import { LINE, UNIT, VIEWS } from './set-plan.js';
import { createSet } from './set.js';
import { createKit } from './toon-kit.js';

const createCamera = () => {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.z = 50;
  return camera;
};

const createCarrier = bun => {
  const carrier = new THREE.Object3D();
  carrier.name = 'carrier';
  carrier.add(bun.group);
  return carrier;
};

const watchContext = (canvas, { onLost, onRestored }) => {
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    onLost();
  });
  canvas.addEventListener('webglcontextrestored', onRestored);
};

const buildStage = (root, { still, onLost, renderer, set }) => {
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  const camera = createCamera();
  const kit = createKit();
  kit.thickness.value = LINE / UNIT;
  scene.add(kit.lights());
  const anchors = createAnchors(scene);
  const props = createProps(kit, anchors);
  const bun = createBun(kit);
  const carrier = createCarrier(bun);
  scene.add(carrier);
  const lens = createLens({ root, camera, renderer, set });
  const seats = createSeats(anchors, carrier, props.lift);
  const journey = createJourney({ root, carrier, seats, lens, onLand: bun.bump });
  let viewName = 'table';

  const render = () => renderer.render(scene, camera);
  const loop = createLoop(root, dt => {
    const isMoving = journey.advance(dt);
    const isBusy = bun.step(dt, still);
    render();
    return isMoving || isBusy;
  });
  const { wake } = loop;

  const view = (name, { instant = false } = {}) => {
    if (loop.isAsleep) return Promise.resolve();
    journey.finish();
    const { page, home } = VIEWS[name];
    const isNewPage = VIEWS[viewName].page !== page;
    const target = { page, home, frame: lens.frameOf(name) };
    viewName = name;
    root.dataset.visning = name;
    if (instant || still) {
      lens.aim(target.frame);
      seats.sit(home);
      wake();
      return Promise.resolve();
    }
    const arrived = journey.start(target, isNewPage);
    wake();
    return arrived;
  };

  const resize = () => {
    lens.measure();
    lens.fit();
    journey.finish();
    lens.aim(lens.frameOf(viewName));
    wake();
  };

  watchContext(canvas, {
    onLost: () => {
      loop.sleep();
      journey.finish();
      onLost();
    },
    onRestored: loop.resume,
  });
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();
  seats.sit('table');
  bun.show(DEFAULTS, 'dough', true);

  return {
    show: (bake, made, { instant = false } = {}) => {
      bun.show(bake, made, instant || still);
      wake();
    },
    view,
    three: { THREE, scene, camera, renderer },
    bun: bun.group,
    anchors,
    carrier,
    kit,
    screenOf: createScreen({ root, lens, bun: bun.group, carrier }),
    picture: createPlatePicture({ renderer, set, lens, seats, journey, bun, render, wake }),
    wake,
    set: { dawn: set.dawn, heat: set.heat, pan: set.pan },
    get frame() {
      return { ...lens.frame, scale: lens.scale };
    },
    dispose: () => {
      loop.sleep();
      observer.disconnect();
      bun.dispose();
      props.dispose();
      kit.dispose();
      renderer.dispose();
      canvas.remove();
      set.dispose();
      root.classList.remove('bageri', 'flytter');
    },
  };
};

export const createStage = (root, { still, onLost }) => {
  const canvas = document.createElement('canvas');
  canvas.className = 'bageri-laerred';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  root.classList.add('bageri');
  const set = createSet(root);
  root.insertBefore(canvas, set.front);
  try {
    return buildStage(root, { still, onLost, renderer, set });
  } catch (error) {
    renderer.dispose();
    canvas.remove();
    set.dispose();
    root.classList.remove('bageri');
    throw error;
  }
};
