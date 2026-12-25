import { domeHeightAt } from '../bun/shape.js';
import { INK, LAYERS } from '../stage/toon-kit.js';

const RINGS = 14;
const SEGMENTS = 36;
const HEM = 1.16;
const BODY = 1.03;
const THICK = 0.03;
const SHELL = 1.05;

const stripes = THREE => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#FFF9EE';
  pen.fillRect(0, 0, 128, 128);
  pen.fillStyle = '#E04F3C';
  for (const at of [26, 36, 92]) pen.fillRect(at, 0, 7, 128);
  pen.fillStyle = 'rgba(43,29,20,0.07)';
  for (let at = 4; at < 128; at += 12) pen.fillRect(0, at, 128, 1);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

export const createCloth = stage => {
  const { THREE } = stage.three;
  const kit = stage.kit;
  const count = (RINGS + 1) * SEGMENTS;
  const position = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const index = [];
  for (let ring = 0; ring < RINGS; ring++)
    for (let seg = 0; seg < SEGMENTS; seg++) {
      const a = ring * SEGMENTS + seg;
      const b = ring * SEGMENTS + ((seg + 1) % SEGMENTS);
      const c = a + SEGMENTS;
      const d = b + SEGMENTS;
      index.push(a, b, c, b, d, c);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const texture = stripes(THREE);
  const material = kit.toon(null, { map: texture, side: THREE.DoubleSide });
  const inkMaterial = new THREE.MeshBasicMaterial({
    color: INK,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
  const cloth = new THREE.Mesh(geometry, material);
  const shell = new THREE.Mesh(geometry, inkMaterial);
  const group = new THREE.Group();
  shell.userData.hull = true;
  shell.scale.setScalar(SHELL);
  group.add(shell, cloth);
  group.name = 'bake-cloth';
  kit.layer(group, LAYERS.top);
  let shape = '';

  const shapeFor = form => {
    const key = [form.radius, form.height, form.wrinkle, form.equator]
      .map(value => value.toFixed(3))
      .join();
    if (key === shape) return false;
    shape = key;
    const reach = form.radius * BODY;
    const hem = form.radius * HEM;
    for (let ring = 0; ring <= RINGS; ring++) {
      const share = ring / RINGS;
      const flat = share * hem;
      for (let seg = 0; seg < SEGMENTS; seg++) {
        const turn = (seg / SEGMENTS) * Math.PI * 2;
        const at = ring * SEGMENTS + seg;
        let height;
        let spread = flat;
        if (flat <= reach) height = domeHeightAt(form, flat / BODY) * BODY + THICK;
        else {
          const t = (flat - reach) / (hem - reach);
          const edge = domeHeightAt(form, reach / BODY) * BODY + THICK;
          height = edge * (1 - t) ** 1.6 + 0.04 * t * (1 - t) * Math.sin(turn * 7 + 1);
          spread = flat * (1 + 0.05 * Math.sin(turn * 5 + 0.7) * t);
        }
        if (form.wrinkle > 0 && flat > 0.06 && flat < reach)
          height += form.wrinkle * 0.05 * Math.sin(turn * 9 + flat * 6) * Math.min(1, flat / 0.3);
        const x = Math.cos(turn) * spread;
        const z = Math.sin(turn) * spread;
        position.set([x, Math.max(0.004, height), z], at * 3);
        uv.set([x / (hem * 2) + 0.5, z / (hem * 2) + 0.5], at * 2);
      }
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.uv.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return true;
  };

  return {
    group,
    follow: shapeFor,
    dispose: () => {
      group.removeFromParent();
      geometry.dispose();
      texture.dispose();
      inkMaterial.dispose();
    },
  };
};
