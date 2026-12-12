import * as THREE from '../assets/three/three.module.min.js';
import { crumbColour, skinColour } from './bun-colours.js';
import { createCrumbTexture } from './bun-textures.js';

const SEGMENTS = [56, 32];
const BUMP = { hvede: 0.02, fuldkorn: 0.03, surdej: 0.05, brioche: 0.012 };

const wave = (x, y, z) =>
  Math.sin(x * 5.1 + 1.3) * Math.sin(y * 4.3 + 0.4) * Math.sin(z * 5.7 + 0.2);

const slashAmount = (x, y, z) => (y > 0.45 && Math.abs(x - 0.22 * Math.sin(z * 3)) < 0.07 ? 1 : 0);

const buildDome = (kind, doughId) => {
  const [width, height] = SEGMENTS;
  const geometry =
    kind === 'whole'
      ? new THREE.SphereGeometry(1, width, height)
      : new THREE.SphereGeometry(
          1,
          width,
          height / 2,
          0,
          Math.PI * 2,
          kind === 'upper' ? 0 : Math.PI / 2,
          Math.PI / 2,
        );
  const position = geometry.attributes.position;
  const unitY = new Float32Array(position.count);
  const noise = new Float32Array(position.count);
  const slash = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    unitY[i] = y;
    noise[i] = wave(x, y, z);
    slash[i] = doughId === 'surdej' ? slashAmount(x, y, z) : 0;
    const bump = 1 + BUMP[doughId] * noise[i] - slash[i] * 0.02;
    const edge = Math.abs(y) < 1e-6 ? 1 : bump;
    position.setXYZ(i, x * edge, y * edge, z * edge);
  }
  geometry.computeVertexNormals();
  geometry.setAttribute(
    'color',
    new THREE.BufferAttribute(new Float32Array(position.count * 3), 3),
  );
  return { geometry, unitY, noise, slash };
};

const paintDome = (dome, doughId, amount) => {
  const colour = dome.geometry.attributes.color;
  const tmp = new THREE.Color();
  for (let i = 0; i < colour.count; i++) {
    const topness = Math.min(1, Math.max(0, (dome.unitY[i] + 0.15) / 0.8));
    const effective = amount * (0.6 + 0.4 * topness);
    const [r, g, b] = skinColour(effective, doughId);
    const light = 1 + dome.noise[i] * 0.06 + dome.slash[i] * 0.22 * Math.max(0, 1.4 - amount);
    tmp.setRGB((r / 255) * light, (g / 255) * light, (b / 255) * light, THREE.SRGBColorSpace);
    colour.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }
  colour.needsUpdate = true;
};

export const createBody = doughId => {
  const skin = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: doughId === 'brioche' ? 0.38 : 0.82,
    metalness: 0,
  });
  const crumbTexture = createCrumbTexture(doughId);
  const faceMaterial = new THREE.MeshStandardMaterial({ map: crumbTexture, roughness: 0.95 });
  const domes = { whole: null, upper: null, lower: null };
  const make = kind => {
    domes[kind] = buildDome(kind, doughId);
    return new THREE.Mesh(domes[kind].geometry, skin);
  };
  const whole = make('whole');
  const upper = make('upper');
  const lower = make('lower');
  const faceGeometry = new THREE.CircleGeometry(1, 56);
  const faceUp = new THREE.Mesh(faceGeometry, faceMaterial);
  faceUp.rotation.x = -Math.PI / 2;
  const faceDown = new THREE.Mesh(faceGeometry, faceMaterial);
  faceDown.rotation.x = Math.PI / 2;
  return {
    whole,
    upper,
    lower,
    faceUp,
    faceDown,
    paint: amount => {
      for (const dome of Object.values(domes)) paintDome(dome, doughId, amount);
    },
    paintFace: (toasted, amount) => {
      const [r, g, b] = crumbColour(doughId, toasted, amount);
      faceMaterial.color.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
    },
    dispose: () => {
      for (const dome of Object.values(domes)) dome.geometry.dispose();
      faceGeometry.dispose();
      skin.dispose();
      faceMaterial.dispose();
      crumbTexture.dispose();
    },
  };
};
