import * as THREE from '../../three/three.module.min.js';
import { createBackdrop } from './scene/backdrop.js';
import { createCameraPath } from './scene/camera-path.js';
import { createExplosion } from './scene/explosion.js';
import { createFigure } from './scene/figure.js';
import { createFigureMotion } from './scene/figure-motion.js';
import { createKnocks } from './scene/knocks.js';
import { FIELD_OF_VIEW } from './scene/measures.js';
import { createMeteor } from './scene/meteor.js';
import { createAim, listenForPointer } from './scene/pointer.js';
import { createRipples } from './scene/ripples.js';
import { createShock } from './scene/shock.js';
import { createStardust } from './scene/stars.js';
import { createStory } from './scene/story.js';
import { createSun } from './scene/sun.js';
import { roomTexture } from './scene/textures.js';

const createRenderer = canvas => {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
};

const createReflections = renderer => {
  const generator = new THREE.PMREMGenerator(renderer);
  const room = roomTexture();
  const { texture } = generator.fromEquirectangular(room);
  generator.dispose();
  room.dispose();
  return texture;
};

const createClock = still => {
  const time = { now: 0, delta: 0, seconds: 0, drift: 0 };
  let startedAt = null;
  let lastAt = null;
  return {
    time,
    tick: now => {
      if (startedAt === null) startedAt = now;
      time.now = now;
      time.delta = lastAt === null ? 0.016 : Math.min(0.05, (now - lastAt) / 1000);
      time.seconds = (now - startedAt) / 1000;
      time.drift = time.seconds * (still ? 0.4 : 1) + 7;
      lastAt = now;
    },
    reset: () => {
      startedAt = null;
      lastAt = null;
    },
  };
};

export function create(canvas, still, source, hooks = {}) {
  const renderer = createRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 300);
  scene.background = new THREE.Color(0x03040a);
  scene.environment = createReflections(renderer);

  const backdrop = createBackdrop();
  const figure = createFigure();
  const stardust = createStardust();
  const sun = createSun();
  const meteor = createMeteor();
  const explosion = createExplosion(sun, camera);
  const ripples = createRipples();
  const { holder } = figure;
  for (const { parts } of [backdrop, sun, figure, stardust, meteor, explosion]) scene.add(...parts);

  const clock = createClock(still);
  const { time } = clock;
  const knocks = createKnocks();
  const motion = createFigureMotion(figure, knocks, camera, still);
  const cameraPath = createCameraPath(camera, still);
  const story = createStory({ camera, sun, meteor, explosion, knocks, figure, hooks });
  const aim = createAim(canvas, camera);
  const pointer = listenForPointer(canvas, {
    isOverFigure: (x, y) => figure.isBorn && aim(x, y).intersectObject(holder, true).length > 0,
    turn: motion.turn,
    tap: createShock({ camera, holder, aim, ripples, knocks, still }),
  });
  let animationFrame = 0;

  const resize = () => {
    const pixelRatio = Math.min(devicePixelRatio || 1, 2);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(innerWidth, innerHeight, false);
    ripples.resize(renderer, camera.aspect);
    stardust.setPixelRatio(pixelRatio);
    meteor.setPixelRatio(pixelRatio);
    sun.place(camera.aspect);
    backdrop.place(camera.aspect, sun.position);
  };

  const draw = () => {
    renderer.render(scene, camera);
    if (ripples.update(time.now)) ripples.draw(renderer);
  };

  const tick = now => {
    animationFrame = requestAnimationFrame(tick);
    clock.tick(now);
    backdrop.turn(time);
    stardust.turn(time);
    story.advance(time);
    motion.move(time, pointer.holdsFigure());
    figure.appear(now);
    cameraPath.move(time, holder.position, story.sinceImpact(time.seconds));
    pointer.showGrip(now);
    draw();
  };

  resize();
  return {
    ready: figure.load(source),
    resize,
    start() {
      if (animationFrame) return;
      clock.reset();
      story.reset();
      ripples.reset();
      knocks.reset();
      motion.reset();
      cameraPath.reset();
      addEventListener('resize', resize);
      resize();
      animationFrame = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      pointer.forget();
      removeEventListener('resize', resize);
    },
  };
}
