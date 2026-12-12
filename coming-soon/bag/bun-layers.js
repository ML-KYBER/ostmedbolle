import * as THREE from '../assets/three/three.module.min.js';
import {
  BUTTER_COLOUR,
  CHEESE_COLOURS,
  HONEY_COLOUR,
  JAM_COLOUR,
  MELTED_COLOUR,
  PEPPER_COLOUR,
  SALT_COLOUR,
} from './bun-colours.js';
import { BUTTER_HEIGHT, MM, seededRandom } from './bun-shape.js';

const SLICE_SIDE = 1.7;
const SLICE_CORNER = 0.13;
const SLICE_TURN = 0.35;
const SCATTER_RADIUS = 0.85;

const paint = (material, rgb) =>
  material.color.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);

const standard = (rgb, roughness) => {
  const material = new THREE.MeshStandardMaterial({ roughness, metalness: 0 });
  paint(material, rgb);
  return material;
};

const SLICE_BEVEL = 0.1;
const SLICE_UNIT = 1 + SLICE_BEVEL * 2;
const AGED = ['lagret', 'ekstra', 'gammel'];

const sliceGeometry = withHoles => {
  const half = SLICE_SIDE / 2;
  const r = SLICE_CORNER;
  const shape = new THREE.Shape();
  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);
  if (withHoles) {
    const random = seededRandom(31);
    for (let i = 0; i < 11; i++) {
      const hole = new THREE.Path();
      const radius = 0.06 + random() * 0.08;
      hole.absarc((random() - 0.5) * 1.2, (random() - 0.5) * 1.2, radius, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
  }
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 1,
    bevelEnabled: true,
    bevelThickness: SLICE_BEVEL,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, SLICE_BEVEL, 0);
  return geometry;
};

const scatter = (geometry, material, count, seed) => {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const random = seededRandom(seed);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random()) * SCATTER_RADIUS;
    dummy.position.set(Math.cos(angle) * radius, 0.02, Math.sin(angle) * radius);
    dummy.rotation.set(random() * 3, random() * 3, random() * 3);
    dummy.scale.setScalar(0.7 + random() * 0.6);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  return mesh;
};

const makeToppings = disposables => {
  const track = (...items) => disposables.push(...items);
  return {
    ingen: () => null,
    peber: () => {
      const geometry = new THREE.IcosahedronGeometry(0.03, 0);
      const material = standard(PEPPER_COLOUR, 0.7);
      track(geometry, material);
      return scatter(geometry, material, 70, 11);
    },
    salt: () => {
      const geometry = new THREE.BoxGeometry(0.05, 0.05, 0.05);
      const material = standard(SALT_COLOUR, 0.4);
      track(geometry, material);
      return scatter(geometry, material, 90, 23);
    },
    honning: () => {
      const points = [];
      for (let i = 0; i < 9; i++) {
        points.push(new THREE.Vector3(-0.72 + i * 0.18, 0.025, (i % 2 ? 1 : -1) * 0.5));
      }
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 140, 0.04, 8);
      const puddle = new THREE.SphereGeometry(0.13, 16, 10);
      const material = standard(HONEY_COLOUR, 0.06);
      material.emissive = new THREE.Color(0x4a2600);
      material.transparent = true;
      material.opacity = 0.93;
      track(tube, puddle, material);
      const holder = new THREE.Group();
      holder.add(new THREE.Mesh(tube, material));
      for (const point of [points[1], points[4], points[7]]) {
        const blob = new THREE.Mesh(puddle, material);
        blob.position.copy(point);
        blob.position.y = 0.01;
        blob.scale.set(1, 0.3, 1);
        holder.add(blob);
      }
      return holder;
    },
    syltetoej: () => {
      const blobGeometry = new THREE.SphereGeometry(0.4, 24, 12);
      const padMaterial = standard(JAM_COLOUR, 0.3);
      const berryGeometry = new THREE.SphereGeometry(0.075, 12, 8);
      const berryMaterial = standard([176, 30, 72], 0.3);
      track(blobGeometry, padMaterial, berryGeometry, berryMaterial);
      const holder = new THREE.Group();
      const random = seededRandom(77);
      for (let i = 0; i < 5; i++) {
        const blob = new THREE.Mesh(blobGeometry, padMaterial);
        const angle = random() * Math.PI * 2;
        const reach = i === 0 ? 0 : 0.25 + random() * 0.15;
        blob.position.set(Math.cos(angle) * reach, 0, Math.sin(angle) * reach);
        blob.scale.set(i === 0 ? 1.15 : 0.7, 0.16, i === 0 ? 1.05 : 0.65);
        holder.add(blob);
      }
      for (let i = 0; i < 6; i++) {
        const berry = new THREE.Mesh(berryGeometry, berryMaterial);
        const angle = random() * Math.PI * 2;
        const radius = 0.05 + random() * 0.4;
        berry.position.set(Math.cos(angle) * radius, 0.05, Math.sin(angle) * radius);
        berry.scale.y = 0.7;
        holder.add(berry);
      }
      return holder;
    },
  };
};

export const createLayers = () => {
  const group = new THREE.Group();
  const disposables = [];
  const plainSlice = sliceGeometry(false);
  const holeySlice = sliceGeometry(true);
  const cheeseMaterial = new THREE.MeshPhysicalMaterial({
    roughness: 0.45,
    clearcoat: 0.3,
    clearcoatRoughness: 0.4,
  });
  const cheese = new THREE.Mesh(plainSlice, cheeseMaterial);
  cheese.rotation.y = SLICE_TURN;
  const butterGeometry = new THREE.CylinderGeometry(1, 1, 1, 48);
  butterGeometry.translate(0, 0.5, 0);
  const butterMaterial = standard(BUTTER_COLOUR, 0.55);
  const butter = new THREE.Mesh(butterGeometry, butterMaterial);
  const toppings = new THREE.Group();
  disposables.push(plainSlice, holeySlice, cheeseMaterial, butterGeometry, butterMaterial);
  const builders = makeToppings(disposables);
  const made = {};
  group.add(butter, cheese, toppings);
  let shown = null;
  return {
    group,
    update: ({ butterId, cheeseId, thickness, toasted, toppingId, spread }) => {
      const butterHeight = BUTTER_HEIGHT[butterId];
      butter.visible = butterHeight > 0;
      const melted = butterId === 'smeltet';
      paint(butterMaterial, melted ? MELTED_COLOUR : BUTTER_COLOUR);
      butterMaterial.roughness = melted ? 0.12 : 0.55;
      const radius = melted ? 0.99 : 0.9;
      butter.scale.set(radius, Math.max(butterHeight, 0.001), radius);
      const cheeseHeight = thickness * MM;
      cheese.position.y = butterHeight - 0.004;
      cheese.scale.set(toasted ? 1.04 : 1, cheeseHeight / SLICE_UNIT, toasted ? 1.04 : 1);
      cheese.geometry = AGED.includes(cheeseId) ? holeySlice : plainSlice;
      paint(cheeseMaterial, CHEESE_COLOURS[cheeseId]);
      cheeseMaterial.emissive.copy(cheeseMaterial.color).multiplyScalar(0.2);
      cheeseMaterial.roughness = toasted ? 0.25 : 0.45;
      if (toppingId !== shown) {
        shown = toppingId;
        toppings.clear();
        made[toppingId] ??= builders[toppingId]();
        if (made[toppingId]) toppings.add(made[toppingId]);
      }
      toppings.position.y = butterHeight + cheeseHeight;
      group.scale.set(spread, 1, spread);
    },
    dispose: () => {
      for (const item of disposables) item.dispose();
    },
  };
};
