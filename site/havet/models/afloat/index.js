import { THREE, INK, ball, createModel, glow, lathe, rod } from '../kit.js';
import { shapes } from './shapes.js';

const ready = new Map();

const modelOf = id => {
  if (!ready.has(id)) {
    const model = createModel();
    shapes[id](model);
    ready.set(id, model.build());
  }
  return ready.get(id).clone();
};

const still = () => {};

const moving = {
  klokke(group) {
    const bell = createModel()
        .add(
          lathe(
            [
              [0.3, -0.42],
              [0.25, -0.34],
              [0.17, -0.12],
              [0.1, 0],
              [0, 0.02],
            ],
            10,
          ),
          (x, y) => (y < -0.33 ? '#dd8a25' : '#ffb43f'),
          { line: 1.8 },
        )
        .add(ball(0.07, 6, 4), INK, { at: [0, -0.46, 0], line: 0 })
        .build(),
      halo = glow(1.5, '#ffca6b', 0.7);
    bell.position.y = 1.62;
    halo.position.y = 1.9;
    group.add(bell, halo);
    return {
      parts: { bell },
      update(t) {
        bell.rotation.set(0.32 * Math.sin(t * 2.6), 0, 0.42 * Math.sin(t * 2.1 + 0.8));
      },
    };
  },
  krog(group) {
    const line = createModel()
      .add(rod(0.022, 0.022, 1, 4).translate(0, 0.5, 0), INK, { line: 0 })
      .build();
    line.position.y = 1.08;
    line.scale.y = 5;
    group.children[0].position.y = 0.4;
    group.add(line);
    return {
      parts: { line },
      update(t) {
        group.children[0].rotation.y = 0.5 * Math.sin(t * 0.9);
      },
    };
  },
};

export const buildAfloat = id => {
  const group = new THREE.Group();
  group.add(modelOf(id));
  return { group, parts: {}, update: still, ...moving[id]?.(group) };
};

export const poolAfloat = (id, count) => {
  const model = createModel();
  shapes[id](model);
  return model.instances(count);
};
