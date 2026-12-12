import * as THREE from '../assets/three/three.module.min.js';
import { createOrbit } from './bun-orbit.js';

const FOV = 32;
const TARGET_HEIGHT = 0.75;

export const hasWebGL = () => {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(gl);
};

export const createStage = ({ canvas, frame, reduced, onLoop }) => {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x8a6a46, 2.1));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-3, 6, 4);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffd9a0, 0.8);
  rim.position.set(4, 3, -5);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xfff0dc, 1.1);
  fill.position.set(0, 1.5, 7);
  scene.add(fill);

  let raf = 0;
  let last = 0;
  const request = () => {
    if (raf) return;
    onLoop('running');
    last = performance.now();
    raf = requestAnimationFrame(step);
  };
  const orbit = createOrbit({
    element: canvas,
    camera,
    target: new THREE.Vector3(0, TARGET_HEIGHT, 0),
    onChange: () => request(),
    reduced,
  });
  function step(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const animating = frame(dt);
    const orbiting = orbit.step(dt);
    const busy = animating || orbiting;
    renderer.render(scene, camera);
    if (busy) raf = requestAnimationFrame(step);
    else onLoop('idle');
  }

  const resize = () => {
    const box = canvas.parentElement.getBoundingClientRect();
    renderer.setSize(box.width, box.height, false);
    camera.aspect = box.width / Math.max(1, box.height);
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(() => {
    resize();
    request();
  }).observe(canvas.parentElement);
  resize();

  return { scene, request, wake: orbit.wake };
};
