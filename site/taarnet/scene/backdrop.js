import * as THREE from '../../assets/three/three.module.min.js';
import { createBuilder, paint } from './mesh-builder.js';
import { SKY, linearOf } from './tones.js';

const SHEET = { width: 2048, height: 1024 };
const DEPTH = 150;
const LAYERS = {
  near: {
    top: 0,
    bottom: 392,
    solid: [100, 384],
    height: 3.4,
    start: 0.45,
    sink: 0.085,
    pan: 0.62,
  },
  far: {
    top: 420,
    bottom: 740,
    solid: [100, 734],
    height: 2.6,
    start: 0.95,
    sink: 0.058,
    pan: 0.36,
  },
};
const DECOR = [
  { box: [0, 760, 264, 1024], size: 1.5, at: [0.27, 0.33] },
  { box: [280, 774, 800, 1008], size: 2.5, at: [-0.26, 0.38] },
  { box: [820, 774, 1340, 1008], size: 2.1, at: [0.2, 0.12] },
  { box: [280, 774, 800, 1008], size: 1.7, at: [-0.34, -0.02] },
];
const TILES = 5;
const FILL_DEPTH = 40;
const STAR_COUNT = 150;

const seeded = seed => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const uv = (x, y) => [x / SHEET.width, 1 - y / SHEET.height];

const quadsGeometry = quads => {
  const position = [],
    uvs = [],
    index = [];
  for (const { x0, x1, y0, y1, from, to } of quads) {
    const first = position.length / 3;
    position.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0);
    uvs.push(from[0], from[1], to[0], from[1], to[0], to[1], from[0], to[1]);
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
};

const layerGeometry = layer => {
  const width = (layer.height * SHEET.width) / (layer.bottom - layer.top),
    quads = [];
  for (let tile = 0; tile < TILES; tile++)
    quads.push({
      x0: (tile - TILES / 2) * width,
      x1: (tile + 1 - TILES / 2) * width,
      y0: 0,
      y1: layer.height,
      from: uv(0, layer.bottom),
      to: uv(SHEET.width, layer.top),
    });
  quads.push({
    x0: (-TILES / 2) * width,
    x1: (TILES / 2) * width,
    y0: -FILL_DEPTH,
    y1: 0.01,
    from: uv(...layer.solid),
    to: uv(layer.solid[0] + 4, layer.solid[1] + 4),
  });
  return { geometry: quadsGeometry(quads), width };
};

const skyGeometry = () => {
  const builder = createBuilder();
  for (let i = 0; i + 1 < SKY.stops.length; i++) {
    const tone = k => ({ day: linearOf(SKY.day[k]), night: linearOf(SKY.night[k]) }),
      y0 = 0.5 - SKY.stops[i],
      y1 = 0.5 - SKY.stops[i + 1];
    builder.fan(
      [
        [-0.5, y1, 0],
        [0.5, y1, 0],
      ],
      tone(i + 1),
      [0, 0, 1],
    );
    builder.fan(
      [
        [0.5, y0, 0],
        [-0.5, y0, 0],
      ],
      tone(i),
      [0, 0, 1],
    );
  }
  const geometry = builder.build(),
    index = [];
  for (let i = 0; i + 1 < SKY.stops.length; i++)
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  geometry.setIndex(index);
  return geometry;
};

const starsGeometry = () => {
  const random = seeded(31),
    position = [];
  for (let i = 0; i < STAR_COUNT; i++) position.push(random() - 0.5, 0.5 - random() * 0.8, 0);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  return geometry;
};

export const createBackdrop = (camera, onReady) => {
  const canvas = document.createElement('canvas'),
    context = canvas.getContext('2d'),
    art = new Image(),
    texture = new THREE.CanvasTexture(canvas),
    material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    }),
    behind = { depthWrite: false },
    sky = new THREE.Mesh(
      skyGeometry(),
      new THREE.MeshBasicMaterial({ vertexColors: true, ...behind }),
    ),
    stars = new THREE.Points(
      starsGeometry(),
      new THREE.PointsMaterial({
        color: 0xfff9ee,
        size: 2.2,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.9,
        ...behind,
      }),
    ),
    group = new THREE.Group(),
    layers = Object.fromEntries(
      Object.entries(LAYERS).map(([name, layer]) => {
        const { geometry, width } = layerGeometry(layer),
          mesh = new THREE.Mesh(geometry, material);
        return [name, { ...layer, mesh, width }];
      }),
    ),
    decor = DECOR.map(({ box, size, at }) => {
      const height = (size * (box[3] - box[1])) / (box[2] - box[0]),
        mesh = new THREE.Mesh(
          quadsGeometry([
            {
              x0: -size / 2,
              x1: size / 2,
              y0: -height / 2,
              y1: height / 2,
              from: uv(box[0], box[3]),
              to: uv(box[2], box[1]),
            },
          ]),
          material,
        );
      return { mesh, at };
    });
  let night = false,
    loaded = false,
    frame = { view: 11, feet: 0.6, aspect: 0.5 },
    last = { angle: 0, climb: 0 };

  canvas.width = SHEET.width;
  canvas.height = SHEET.height;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  sky.renderOrder = -10;
  stars.renderOrder = -9;
  stars.visible = false;
  layers.far.mesh.renderOrder = -7;
  layers.near.mesh.renderOrder = -6;
  decor.forEach(({ mesh }) => (mesh.renderOrder = -8));
  for (const item of [sky, stars, group]) {
    item.frustumCulled = false;
    camera.add(item);
  }
  group.add(layers.far.mesh, layers.near.mesh, ...decor.map(({ mesh }) => mesh));
  group.traverse(item => (item.frustumCulled = false));
  group.visible = false;

  const draw = () => {
    if (!loaded) return;
    context.clearRect(0, 0, SHEET.width, SHEET.height);
    context.drawImage(
      art,
      0,
      night ? SHEET.height : 0,
      SHEET.width,
      SHEET.height,
      0,
      0,
      SHEET.width,
      SHEET.height,
    );
    texture.needsUpdate = true;
    group.visible = true;
  };

  const place = () => {
    const feetLine = (0.5 - frame.feet) * frame.view;
    for (const layer of Object.values(layers)) {
      const shift = (last.angle * layer.pan) % layer.width;
      layer.mesh.position.set(shift, feetLine + layer.start - layer.sink * last.climb, 0);
    }
    for (const { mesh, at } of decor)
      mesh.position.set(at[0] * Math.max(frame.view * frame.aspect, 5.2), at[1] * frame.view, 0);
  };

  art.addEventListener('load', () => {
    loaded = true;
    draw();
    onReady();
  });
  art.src = new URL('../udsigt.svg', import.meta.url).href;

  return {
    frame: (fov, aspect, view, feet) => {
      const tall = 2 * DEPTH * Math.tan((fov * Math.PI) / 360),
        scale = tall / view;
      frame = { view, feet, aspect };
      sky.position.set(0, 0, -DEPTH - 2);
      sky.scale.set(tall * aspect * 1.05, tall * 1.05, 1);
      stars.position.set(0, 0, -DEPTH - 1);
      stars.scale.set(tall * aspect, tall, 1);
      group.position.set(0, 0, -DEPTH);
      group.scale.setScalar(scale);
      place();
    },
    update: (angle, climb) => {
      last = { angle, climb };
      place();
    },
    setNight: on => {
      night = on;
      paint(sky.geometry, on);
      stars.visible = on;
      draw();
    },
    setShown: on => {
      group.visible = on && loaded;
    },
    dispose: () => {
      texture.dispose();
      material.dispose();
      sky.geometry.dispose();
      stars.geometry.dispose();
    },
  };
};
