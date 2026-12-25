import { DOUGHS } from '../bake/options.js';
import { skinColour } from '../bun/colours.js';
import { seededRandom } from '../bun/shape.js';
import { LAYERS } from '../stage/toon-kit.js';

export const GAP = 0.95;
const WIDTH = 256;
const HEIGHT = 128;
const RADIUS = 0.56;
const SQUASH = 0.62;
const FAR_SCALE = 0.52;

const PAINT = {
  hvede: { base: [240, 206, 150], dust: [26, [255, 246, 226], 0.7, 5, 14] },
  fuldkorn: {
    base: [188, 138, 84],
    dust: [40, [236, 200, 146], 0.7, 2, 5],
    seeds: [110, [88, 56, 28]],
  },
  surdej: {
    base: [228, 190, 134],
    dust: [10, [255, 250, 240], 0.9, 14, 30],
    slash: true,
  },
  brioche: {
    base: [246, 184, 80],
    dust: [3, [255, 236, 170], 0.8, 14, 30],
    shine: true,
  },
};

const css = (rgb, alpha = 1) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;

const paint = (THREE, id, seed) => {
  const random = seededRandom(seed),
    canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const pen = canvas.getContext('2d'),
    spec = PAINT[id];
  const raw = skinColour(0, id),
    base = spec.base.map((value, i) => Math.round((value + raw[i]) / 2));
  pen.fillStyle = css(base);
  pen.fillRect(0, 0, WIDTH, HEIGHT);
  const blob = (x, y, w, h, tilt) => {
    for (const shift of [-WIDTH, 0, WIDTH]) {
      pen.beginPath();
      pen.ellipse(x + shift, y, w, h, tilt, 0, Math.PI * 2);
      pen.fill();
    }
  };
  const [count, colour, alpha, low, high] = spec.dust;
  pen.fillStyle = css(colour, alpha);
  for (let i = 0; i < count; i++) {
    const w = low + random() * (high - low);
    blob(random() * WIDTH, 18 + random() * 70, w, w * (0.5 + random() * 0.4), random() * 3);
  }
  if (spec.seeds) {
    pen.fillStyle = css(spec.seeds[1]);
    for (let i = 0; i < spec.seeds[0]; i++)
      blob(random() * WIDTH, 14 + random() * 90, 2.6, 1.5, random() * 3);
  }
  if (spec.slash) {
    pen.strokeStyle = css([150, 104, 56], 0.9);
    pen.lineWidth = 3;
    for (const x of [70, 90]) {
      pen.beginPath();
      pen.moveTo(x, 30);
      pen.lineTo(x + 18, 70);
      pen.stroke();
    }
  }
  if (spec.shine) {
    pen.fillStyle = css([255, 244, 200], 0.85);
    blob(78, 34, 22, 8, -0.5);
    blob(104, 50, 6, 3, -0.5);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

export const createDoughBalls = stage => {
  const { THREE } = stage.three,
    kit = stage.kit,
    group = new THREE.Group(),
    geometry = new THREE.SphereGeometry(1, 32, 20),
    textures = [];
  group.name = 'dough-balls';
  group.visible = false;
  kit.track(geometry);
  const balls = DOUGHS.map((dough, index) => {
    const texture = paint(THREE, dough.id, 40 + index * 17);
    textures.push(texture);
    const holder = new THREE.Group(),
      body = kit.outline(new THREE.Mesh(geometry, kit.toon(null, { map: texture })));
    body.scale.set(RADIUS, RADIUS * SQUASH, RADIUS);
    body.position.y = RADIUS * SQUASH * 0.92;
    body.rotation.y = 0.9 - index * 0.5;
    const shadow = kit.shadow(RADIUS * 1.04, RADIUS * 0.96);
    holder.add(shadow, body);
    holder.name = `dough-${dough.id}`;
    kit.layer(holder, LAYERS.body);
    shadow.renderOrder = -2;
    group.add(holder);
    return holder;
  });

  const layout = position => {
    balls.forEach((holder, index) => {
      const gap = index - position,
        far = Math.abs(gap);
      holder.visible = far < 2.3;
      const scale = 1 - (1 - FAR_SCALE) * Math.min(1, far);
      holder.position.set(gap * GAP, 0, far > 1 ? -0.02 * far : 0);
      holder.scale.setScalar(scale);
    });
    stage.wake();
  };

  return {
    group,
    layout,
    balls,
    dispose: () => {
      group.removeFromParent();
      geometry.dispose();
      for (const texture of textures) texture.dispose();
    },
  };
};
