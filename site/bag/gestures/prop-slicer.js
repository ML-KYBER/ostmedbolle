import * as THREE from '../../assets/three/three.module.min.js';
import { FAR, NEAR, RULER, SLAB, TIP_REST, X0, MM } from './cheese-layout.js';
import { IRON, ORANGE } from '../stage/paints.js';
import { along, dispose, flat, onTop, smoothLine, solid } from './prop-parts.js';

const BLADE = 0.3;
const HANDLE = 0.22;
const INK = [43, 29, 20];
const PAPER = [250, 230, 172];

const rulerTexture = () => {
  const width = 700;
  const height = 90;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d');
  pen.fillStyle = `rgb(${PAPER.join(',')})`;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = `rgb(${INK.join(',')})`;
  pen.font = '700 30px "DM Sans", sans-serif';
  pen.textAlign = 'center';
  for (let k = 0; k <= 9; k++) {
    const x = ((X0 + k * MM - (RULER.x - RULER.length / 2)) / RULER.length) * width;
    pen.fillRect(x - 2, 0, 4, k ? 34 : 50);
    if (k) pen.fillText(String(k), x, 76);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

export const createSlicer = stage => {
  const group = new THREE.Group();
  group.name = 'slicer-set';
  const texture = rulerTexture();
  const rulerGeometry = new THREE.BoxGeometry(RULER.length, RULER.height, RULER.depth);
  rulerGeometry.translate(0, RULER.height / 2, 0);
  const sideTone = stage.kit.toon(PAPER);
  const ruler = smoothLine(
    stage,
    new THREE.Mesh(rulerGeometry, [
      sideTone,
      sideTone,
      stage.kit.toon(null, { map: texture }),
      sideTone,
      sideTone,
      sideTone,
    ]),
  );
  ruler.position.set(RULER.x, 0, RULER.z);
  const tool = new THREE.Group();
  const inner = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(-0.07, 0.055);
  shape.lineTo(-BLADE, 0.055);
  shape.lineTo(-BLADE, -0.055);
  shape.lineTo(-0.07, -0.055);
  shape.closePath();
  const blade = solid(stage, flat(shape, 0.03), IRON);
  const handle = solid(stage, along(new THREE.CapsuleGeometry(0.065, HANDLE, 4, 10)), ORANGE);
  handle.position.set(-BLADE - HANDLE / 2 - 0.02, 0.04, 0);
  inner.add(blade, handle);
  inner.rotation.y = Math.PI / 2;
  tool.add(inner);
  const guideGeometry = new THREE.BoxGeometry(0.022, 0.012, SLAB.depth + 0.02);
  const guide = solid(stage, guideGeometry, INK, false);
  guide.position.set(X0 + 4 * MM, SLAB.height + 0.006, SLAB.z);
  const gapGeometry = new THREE.BoxGeometry(0.05, 0.02, 1);
  const gap = solid(stage, gapGeometry, INK, false);
  gap.visible = false;
  group.add(ruler, tool, guide, gap);
  onTop(stage, group);

  const place = (mm, pull) => {
    const x = X0 + mm * MM;
    const tip = TIP_REST - pull;
    tool.position.set(x, 0.09 + pull * 0.2, tip);
    guide.position.x = x;
    gap.position.x = x;
    const reach = Math.max(0, NEAR - Math.max(tip, FAR));
    gap.visible = pull > 0.02 && tip < NEAR;
    gap.scale.z = Math.max(0.001, reach);
    gap.position.set(x, SLAB.height + 0.012, NEAR - reach / 2);
    stage.wake();
  };

  return {
    group,
    place,
    handleAt: pull => ({ z: TIP_REST - pull + BLADE + HANDLE * 0.6, y: 0.1 }),
    dispose: () => {
      texture.dispose();
      dispose(group);
    },
  };
};
