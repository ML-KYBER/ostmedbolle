import * as THREE from '../../assets/three/three.module.min.js';
import { createBodies, createSelectionRing } from './bodies.js';
import { createRing, createSky, createStarSky, createSun } from './sky.js';
import { createViewShift } from './view-shift.js';

const STARS = 2600;
const EDGE = 1.15;

const createRenderer = (canvas, antialias, pixelRatio) => {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(pixelRatio);
  return renderer;
};

export const createScene = (canvas, { planets, rings }, { antialias, pixelRatio, still }) => {
  const renderer = createRenderer(canvas, antialias, pixelRatio);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1400);
  const sky = createSky();
  const stars = createStarSky(STARS);
  const sun = createSun();
  const sunScale = sun.scale.x;
  scene.background = new THREE.Color(0x03040a);
  scene.add(sky, stars, sun);
  for (const ring of rings) scene.add(createRing(ring.radius));
  const bodies = createBodies(planets);
  for (const { group } of bodies) scene.add(group);
  const selectionRing = createSelectionRing();
  scene.add(selectionRing);

  const size = { width: 1, height: 1 };
  const shift = createViewShift(camera, size, still);
  const projected = new THREE.Vector3();
  let time = 0;
  let selected = -1;

  const planetPosition = (index, out) => {
    const planet = planets[index];
    const ring = rings[planet.ringIndex];
    const angle = planet.angle + ring.speed * time;
    return out.set(Math.cos(angle) * ring.radius, planet.height, Math.sin(angle) * ring.radius);
  };

  const resize = (width, height) => {
    size.width = width;
    size.height = height;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    shift.apply();
    stars.material.uniforms.uPx.value = pixelRatio;
  };

  const updateBodies = (dt, moves) => {
    planets.forEach((planet, i) => {
      const { group, body, moons } = bodies[i];
      planetPosition(i, group.position);
      if (!moves) return;
      body.rotation.y += planet.spin * dt;
      for (const moon of moons) moon.pivot.rotation.y += moon.speed * dt;
    });
  };

  const updateSelectionRing = () => {
    if (selected < 0) return;
    planetPosition(selected, selectionRing.position);
    const distance = selectionRing.position.distanceTo(camera.position);
    selectionRing.scale.setScalar(Math.max(planets[selected].radius, distance * 0.012));
    selectionRing.quaternion.copy(camera.quaternion);
  };

  const update = (dt, orbit) => {
    shift.update(dt);
    const moves = orbit && !still;
    if (moves) time += dt;
    updateBodies(dt, moves);
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);
    stars.material.uniforms.uTime.value = still ? 0 : time;
    sun.scale.setScalar(sunScale * (still ? 1 : 1 + Math.sin(time * 1.3) * 0.015));
    updateSelectionRing();
    renderer.render(scene, camera);
  };

  const projectPoint = (point, out) => {
    projected.copy(point);
    out.distance = projected.distanceTo(camera.position);
    projected.project(camera);
    out.x = ((projected.x + 1) / 2) * size.width;
    out.y = ((1 - projected.y) / 2) * size.height;
    out.visible = projected.z < 1 && Math.abs(projected.x) < EDGE && Math.abs(projected.y) < EDGE;
    return out;
  };

  const projectPlanet = (index, out) => {
    projectPoint(planetPosition(index, projected), out);
    out.radius =
      (planets[index].radius * size.height) /
      (2 * out.distance * Math.tan((camera.fov * Math.PI) / 360));
    return out;
  };

  const setSelected = index => {
    selected = index;
    selectionRing.visible = index >= 0;
  };

  return {
    camera,
    resize,
    update,
    projectPlanet,
    projectPoint,
    planetPosition,
    setShift: shift.set,
    moving: shift.moving,
    setSelected,
  };
};
