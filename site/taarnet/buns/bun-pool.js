import * as THREE from '../../assets/three/three.module.min.js';
import { bunShapes } from './bun-shapes.js';
import { bunParts } from './niche-bun.js';
import { TONES } from '../scene/tones.js';
import { BRIGHT_STEPS, flatMaterial, inkMaterial, toonMaterial } from '../scene/toon-kit.js';

const BUNS = 48;
const FLAG_AT = new THREE.Vector3(-0.24, 0, -0.07);
const HULLS = {
  base: 'baseHull',
  top: 'topHull',
  cheese: 'cheeseHull',
  holed: 'cheeseHull',
  cloth: 'cloth',
};
const KINDS = {
  shade: 'shade',
  base: 'lit',
  butter: 'bright',
  cheese: 'bright',
  holed: 'bright',
  top: 'lit',
  markPlain: 'lit',
  markSeeds: 'lit',
  markSlash: 'lit',
  markFlour: 'lit',
  cloth: 'lit',
  tag: 'flat',
  flag: 'flat',
};
const TINTED = ['base', 'butter', 'cheese', 'holed', 'top', 'cloth'];
const DOUBLE = ['base', 'top'];

const colourOf = rgb => new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2]);

export const createBunPool = parent => {
  const shapes = bunShapes(),
    materials = {
      lit: toonMaterial({ vertexColors: true }),
      bright: toonMaterial({ vertexColors: true, steps: BRIGHT_STEPS }),
      flat: flatMaterial(),
      shade: new THREE.MeshBasicMaterial({ color: colourOf(TONES.nicheShade.day) }),
      ink: inkMaterial(),
    },
    meshes = {},
    hulls = {},
    counts = {},
    group = new THREE.Group(),
    local = new THREE.Matrix4(),
    world = new THREE.Matrix4(),
    grown = new THREE.Matrix4(),
    at = new THREE.Vector3(),
    size = new THREE.Vector3(),
    upright = new THREE.Quaternion(),
    tint = new THREE.Color();

  for (const [shape, kind] of Object.entries(KINDS)) {
    const capacity = DOUBLE.includes(shape) ? BUNS * 2 : BUNS,
      mesh = new THREE.InstancedMesh(shapes[shape], materials[kind], capacity);
    mesh.frustumCulled = false;
    mesh.count = 0;
    meshes[shape] = mesh;
    if (HULLS[shape]) {
      const hull = new THREE.InstancedMesh(shapes[HULLS[shape]], materials.ink, capacity);
      hull.instanceMatrix = mesh.instanceMatrix;
      hull.frustumCulled = false;
      hull.count = 0;
      hulls[shape] = hull;
      group.add(hull);
    }
    group.add(mesh);
  }
  for (const shape of TINTED) meshes[shape].setColorAt(0, tint.setRGB(1, 1, 1));
  group.name = 'boller';
  parent.add(group);

  const put = (shape, matrix, colour) => {
    const mesh = meshes[shape],
      slot = counts[shape];
    if (slot >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(slot, matrix);
    if (colour) mesh.setColorAt(slot, tint.setRGB(colour[0], colour[1], colour[2]));
    counts[shape] = slot + 1;
  };

  const fill = entries => {
    for (const shape of Object.keys(meshes)) counts[shape] = 0;
    for (const { frame, sculpture, grow = 1, flagged = false, backed = true } of entries.slice(
      0,
      BUNS,
    )) {
      grown.makeScale(grow, grow, grow).premultiply(frame);
      for (const part of bunParts(sculpture, { backed })) {
        local.compose(at.fromArray(part.at), upright, size.fromArray(part.size));
        put(
          part.shape,
          world.multiplyMatrices(part.shape === 'shade' ? frame : grown, local),
          part.colour,
        );
      }
      if (flagged) put('flag', world.multiplyMatrices(frame, local.makeTranslation(FLAG_AT)));
    }
    for (const [shape, mesh] of Object.entries(meshes)) {
      mesh.count = counts[shape];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (hulls[shape]) hulls[shape].count = counts[shape];
    }
  };

  return {
    fill,
    setNight: night =>
      materials.shade.color.copy(colourOf(night ? TONES.nicheShade.night : TONES.nicheShade.day)),
    dispose: () => {
      parent.remove(group);
      Object.values(materials).forEach(material => material.dispose());
      Object.values(meshes).forEach(mesh => mesh.dispose());
      Object.values(hulls).forEach(mesh => mesh.dispose());
    },
  };
};
