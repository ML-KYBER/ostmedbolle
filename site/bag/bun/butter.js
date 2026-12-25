import * as THREE from '../../assets/three/three.module.min.js';
import { createButterPaint } from './butter-paint.js';
import { BUTTER_COLOUR, MELTED_COLOUR } from './colours.js';
import { domeHeightAt } from './shape.js';

export const SLAB_HEIGHT = 0.1;

const PROFILE = [
  [0, 0],
  [0.97, 0],
  [0.93, 0.62],
  [0.78, 0.98],
  [0.45, 1.06],
  [0, 1],
];
const DRIP_TURNS = [1.05, 1.9, 2.75];

const slabShape = () => {
  const geometry = new THREE.LatheGeometry(
    PROFILE.map(([x, y]) => new THREE.Vector2(x, y)),
    30,
  );
  const spot = geometry.attributes.position;
  for (let i = 0; i < spot.count; i++) {
    const x = spot.getX(i);
    const z = spot.getZ(i);
    const turn = Math.atan2(z, x);
    const lump = 1 + 0.045 * Math.sin(turn * 5 + 0.6) + 0.03 * Math.sin(turn * 9);
    const height = spot.getY(i) * (1 + 0.1 * Math.sin(x * 7) * Math.cos(z * 6));
    spot.setXYZ(i, x * lump, height, z * lump);
  }
  geometry.computeVertexNormals();
  const { normal } = geometry.attributes;
  for (let i = 0; i < spot.count; i++)
    if (Math.hypot(spot.getX(i), spot.getZ(i)) < 0.001)
      normal.setXYZ(i, 0, spot.getY(i) > 0.5 ? 1 : -1, 0);
  return geometry;
};

const createDrips = (kit, geometry) => {
  const mesh = new THREE.InstancedMesh(geometry, kit.toon(MELTED_COLOUR), DRIP_TURNS.length);
  mesh.name = 'butter-drips';
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();

  const place = ({ amount, radius, base, form, soak }) => {
    const reach = form ? form.radius * 0.8 : radius;
    const top = form ? domeHeightAt(form, reach) : base;
    DRIP_TURNS.forEach((turn, i) => {
      const long = (0.09 + 0.05 * ((i * 7) % 3)) * amount * (1 - 0.7 * soak);
      dummy.position.set(Math.cos(turn) * reach, top - long * 0.7, Math.sin(turn) * reach);
      dummy.scale.set(0.06, long, 0.06);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };

  return { mesh, place };
};

export const createButter = kit => {
  const slabGeometry = slabShape();
  const solid = kit.toon(BUTTER_COLOUR);
  const slab = kit.outline(new THREE.Mesh(slabGeometry, solid));
  slab.name = 'butter';
  const patGeometry = new THREE.SphereGeometry(1, 14, 8);
  const pat = kit.outline(new THREE.Mesh(patGeometry, solid));
  pat.name = 'butter-pat';
  const dripGeometry = new THREE.SphereGeometry(1, 10, 8);
  const drips = createDrips(kit, dripGeometry);
  kit.track(slabGeometry, patGeometry, dripGeometry);
  const paint = createButterPaint(kit);
  const group = new THREE.Group();
  group.add(slab, pat, drips.mesh, paint.mesh);
  const frame = { y: 0, radius: 1, whole: false };
  group.userData.hand = { paint, frame };

  const shapePaint = ({ butterId, amount, radius, soak }, level, isWhole) => {
    frame.y = level;
    frame.radius = radius;
    frame.whole = isWhole;
    paint.soak = soak;
    if (paint.strokes && (isWhole || !paint.owns(butterId))) paint.clear();
    paint.mesh.visible = !isWhole && (paint.live || (paint.owns(butterId) && amount > 0.01));
    paint.mesh.position.y = level;
    paint.mesh.scale.set(radius, 1, radius);
  };

  const shape = butter => {
    const { butterId, amount, radius, base, form } = butter;
    const isWhole = Boolean(form);
    const isThick = butterId === 'tykt';
    const isShown = amount > 0.01;
    shapePaint(butter, base + paint.paintY, isWhole);
    slab.visible = isThick && !isWhole && isShown;
    pat.visible = isThick && isWhole && isShown;
    drips.mesh.visible = butterId === 'smeltet' && isShown;
    slab.position.y = base;
    slab.scale.set(radius * 0.9, SLAB_HEIGHT * amount, radius * 0.9);
    if (pat.visible) {
      pat.position.y = form.height - 0.01;
      pat.scale.set(0.2 * amount, 0.09 * amount, 0.16 * amount);
    }
    if (drips.mesh.visible) drips.place(butter);
    return isThick && !isWhole ? SLAB_HEIGHT * amount : 0;
  };

  return { group, shape, owns: (butterId, isWhole) => !isWhole && paint.owns(butterId) };
};
