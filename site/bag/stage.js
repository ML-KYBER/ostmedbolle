import * as THREE from '../assets/three/three.module.min.js';
import { createBun } from './bun-model.js';
import { LINE, PICTURE, SPOTS, UNIT, VIEWS } from './set-plan.js';
import { createPointer } from './stage-pointer.js';
import { createProps } from './stage-props.js';
import { createSet } from './stage-set.js';
import { diveFrame, frameFor, mixFrames } from './stage-views.js';
import { createKit } from './toon-kit.js';

const MOVE_SECONDS = 0.7;
const HOP_HEIGHT = 0.9;
const ANTIALIAS_FROM = 0;

const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export const hasWebGL = () => {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(gl);
};

const buildStage = (root, { still, onLost, renderer, canvas, set }) => {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.z = 50;
  const kit = createKit();
  kit.thickness.value = LINE / UNIT;
  scene.add(kit.lights());

  const anchors = {};
  for (const [name, spot] of Object.entries(SPOTS)) {
    const anchor = new THREE.Object3D();
    anchor.name = name;
    anchor.position.set(spot.x / UNIT, -spot.y / UNIT, 0);
    anchor.rotation.x = THREE.MathUtils.degToRad(spot.pitch);
    scene.add(anchor);
    anchors[name] = anchor;
  }
  const props = createProps(kit, anchors);
  const bun = createBun(kit);
  const carrier = new THREE.Object3D();
  carrier.name = 'carrier';
  carrier.add(bun.group);
  scene.add(carrier);

  let size = { width: 1, height: 1 },
    viewName = 'table',
    home = 'table',
    frame = frameFor(VIEWS.table, 1, 1),
    move = null,
    frameId = 0,
    last = 0,
    lost = false,
    gone = false;

  const seat = name => ({
    position: anchors[name].position
      .clone()
      .add(new THREE.Vector3(0, props.lift[name] ?? 0, 0).applyEuler(anchors[name].rotation)),
    pitch: anchors[name].rotation.x,
  });
  const sit = name => {
    const { position, pitch } = seat(name);
    carrier.position.copy(position);
    carrier.rotation.x = pitch;
    home = name;
  };

  const aim = box => {
    frame = box;
    set.frame(box);
    camera.left = box.x / UNIT;
    camera.right = (box.x + box.width) / UNIT;
    camera.top = -box.y / UNIT;
    camera.bottom = -(box.y + box.height) / UNIT;
    camera.updateProjectionMatrix();
  };
  const fade = amount => root.style.setProperty('--dyk', amount.toFixed(3));

  const finish = () => {
    const done = move;
    move = null;
    aim(done.to);
    sit(done.home);
    fade(1);
    root.classList.remove('flytter');
    done.resolve();
  };

  const advance = dt => {
    if (!move) return false;
    move.clock += dt;
    const t = Math.min(1, move.clock / MOVE_SECONDS);
    if (move.dive) {
      const half = t < 0.5,
        part = ease(half ? t * 2 : (t - 0.5) * 2);
      if (!half && !move.swapped) {
        move.swapped = true;
        sit(move.home);
      }
      aim(half ? mixFrames(move.from, move.out, part) : mixFrames(move.back, move.to, part));
      fade(half ? 1 - part : part);
    } else {
      const part = ease(t);
      aim(mixFrames(move.from, move.to, part));
      if (move.hop) {
        carrier.position.lerpVectors(move.hop.from.position, move.hop.to.position, part);
        carrier.position.y += Math.sin(Math.PI * part) * HOP_HEIGHT;
        carrier.rotation.x = move.hop.from.pitch + (move.hop.to.pitch - move.hop.from.pitch) * part;
      }
    }
    if (t >= 1) {
      const hopped = Boolean(move.hop);
      finish();
      if (hopped) bun.bump();
    }
    return true;
  };

  const render = () => renderer.render(scene, camera);

  const tick = now => {
    frameId = 0;
    if (lost || gone) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const moving = advance(dt);
    const busy = bun.step(dt, still);
    render();
    root.dataset.loop = moving || busy ? 'running' : 'idle';
    if (moving || busy) frameId = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (frameId || lost || gone) return;
    last = performance.now();
    frameId = requestAnimationFrame(tick);
  };

  const view = (name, { instant = false } = {}) => {
    const target = VIEWS[name];
    if (!target) return Promise.reject(new Error(`view ${name}`));
    if (lost || gone) return Promise.resolve();
    if (move) finish();
    const to = frameFor(target, size.width, size.height),
      from = frame,
      pageChange = VIEWS[viewName].page !== target.page;
    viewName = name;
    root.dataset.visning = name;
    if (instant || still) {
      aim(to);
      sit(target.home);
      wake();
      return Promise.resolve();
    }
    return new Promise(resolve => {
      move = { clock: 0, from, to, home: target.home, resolve };
      if (pageChange) {
        move.dive = true;
        move.out = diveFrame(from, target.page === 'board');
        move.back = diveFrame(to, target.page !== 'board');
      } else if (target.home !== home) move.hop = { from: seat(home), to: seat(target.home) };
      root.classList.add('flytter');
      wake();
    });
  };

  const resize = () => {
    const bounds = root.getBoundingClientRect();
    size = { width: Math.max(1, bounds.width), height: Math.max(1, bounds.height) };
    renderer.setSize(size.width, size.height, false);
    if (move) finish();
    aim(frameFor(VIEWS[viewName], size.width, size.height));
    wake();
  };

  const { screenOf, pointAt, scale } = createPointer({
    root,
    scene,
    camera,
    bun: bun.group,
    carrier,
    state: {
      get size() {
        return size;
      },
      get frame() {
        return frame;
      },
      get viewName() {
        return viewName;
      },
    },
  });

  const picture = async () => {
    const { width, height, frame: box } = PICTURE;
    if (move) finish();
    const [behind, before] = await set.raster(box, width, height);
    const kept = { frame, home, ratio: renderer.getPixelRatio() };
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    aim(box);
    sit('plate');
    bun.step(0, true);
    render();
    const sheet = document.createElement('canvas');
    sheet.width = width;
    sheet.height = height;
    const pen = sheet.getContext('2d');
    pen.drawImage(behind, 0, 0, width, height);
    pen.drawImage(canvas, 0, 0, width, height);
    pen.drawImage(before, 0, 0, width, height);
    renderer.setPixelRatio(kept.ratio);
    renderer.setSize(size.width, size.height, false);
    aim(kept.frame);
    sit(kept.home);
    render();
    wake();
    return sheet;
  };

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(frameId);
    frameId = 0;
    if (move) finish();
    onLost?.();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    wake();
  });
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();
  sit('table');
  bun.show(
    {
      dough: 0,
      proof: 0,
      temp: 200,
      minutes: 15,
      cut: 1,
      butter: 0,
      cheese: 0,
      thickness: 4,
      topping: 0,
    },
    'dough',
    true,
  );

  return {
    show: (bake, made, { instant = false } = {}) => {
      bun.show(bake, made, instant || still);
      wake();
    },
    view,
    three: { THREE, scene, camera, renderer },
    bun: bun.group,
    anchors,
    screenOf,
    pointAt,
    picture,
    wake,
    resize,
    set: { dawn: set.dawn, heat: set.heat, pan: set.pan },
    line: on => {
      kit.line(on);
      wake();
    },
    kit,
    carrier,
    get viewName() {
      return viewName;
    },
    get frame() {
      return { ...frame, scale: scale() };
    },
    dispose: () => {
      gone = true;
      cancelAnimationFrame(frameId);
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

export const createStage = (root, { still = false, onLost = null } = {}) => {
  const canvas = document.createElement('canvas');
  canvas.className = 'bageri-laerred';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: innerWidth >= ANTIALIAS_FROM,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  root.classList.add('bageri');
  const set = createSet(root);
  root.insertBefore(canvas, set.front);
  try {
    return buildStage(root, { still, onLost, renderer, canvas, set });
  } catch (error) {
    renderer.dispose();
    canvas.remove();
    set.dispose();
    root.classList.remove('bageri');
    throw error;
  }
};
