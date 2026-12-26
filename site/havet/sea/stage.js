import * as THREE from '../../assets/three/three.module.min.js';
import { addLights } from '../../taarnet/scene/toon-kit.js';
import { setInkSize } from '../models/kit.js';

const RATIOS = [2, 1.7, 1.4, 1.15, 1];
const SLOW_MS = 21;
const SAMPLE = 80;
const LONGEST = 0.05;

export const createStage = ({ canvas, onLost, onBack }) => {
  const phone = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !phone || devicePixelRatio < 2,
    powerPreference: 'high-performance',
  });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 1, 0.3, 1100);
  const lights = addLights(scene);
  let width = 0;
  let height = 0;
  let step = 0;
  let frame = 0;
  let last = 0;
  let tick = null;
  let spent = 0;
  let counted = 0;

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.info.autoReset = true;

  const ratio = () => Math.min(devicePixelRatio || 1, RATIOS[step]);

  const resize = () => {
    const box = canvas.parentElement.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(box.width));
    const nextHeight = Math.max(1, Math.round(box.height));
    if (nextWidth === width && nextHeight === height) return;
    width = nextWidth;
    height = nextHeight;
    renderer.setPixelRatio(ratio());
    renderer.setSize(width, height, false);
    setInkSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  const watchPace = ms => {
    if (ms > 120) return;
    spent += ms;
    counted += 1;
    if (counted < SAMPLE) return;
    const mean = spent / counted;
    spent = counted = 0;
    if (mean < SLOW_MS || step === RATIOS.length - 1) return;
    step += 1;
    renderer.setPixelRatio(ratio());
    renderer.setSize(width, height, false);
  };

  const loop = now => {
    frame = requestAnimationFrame(loop);
    const ms = now - last;
    last = now;
    if (!tick) return;
    watchPace(ms);
    tick(Math.min(LONGEST, Math.max(0.001, ms / 1000)));
    renderer.render(scene, camera);
  };

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
    onLost?.();
  });
  canvas.addEventListener('webglcontextrestored', () => onBack?.());

  new ResizeObserver(resize).observe(canvas.parentElement);
  resize();

  return {
    renderer,
    scene,
    camera,
    phone,
    size: () => ({ width, height }),
    setNight: lights.setNight,
    start(next) {
      tick = next;
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(loop);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
    draw: () => renderer.render(scene, camera),
  };
};
