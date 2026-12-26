import { THREE, createModel, glow, ray, isNight, rod, tube } from '../kit.js';

export const hookFor = (model, [x, y, z]) =>
  model.add(
    tube(
      [
        [x, y - 0.5, z + 0.1],
        [x, y + 0.2, z],
        [x + 0.03, y + 0.62, z - 0.02],
        [x + 0.14, y + 0.74, z - 0.12],
        [x + 0.27, y + 0.66, z - 0.22],
      ],
      0.024,
      8,
      5,
    ),
    '#4a3d60',
    { line: 1.4 },
  );

export const lampAt = ([x, y, z]) => [x + 0.27, y + 0.66, z - 0.22];

export const createLantern = () => {
  const swing = new THREE.Group();
  const halo = glow(1.9, '#ffca6b', 0.75);
  const heart = glow(0.7, '#fff3c4', 0.7);
  const light = ray(36, 0.3, 9);
  light.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  light.renderOrder = 2;
  let strong = false;
  return {
    swing,
    light,
    build(level) {
      strong = level === 2;
      const size = strong ? 1.55 : 1;
      const model = createModel();
      model
        .add(rod(0.09, 0.11, 0.18, 8), '#ffe9a8', { at: [0, -0.2, 0], line: 1.6, lamp: true })
        .add(new THREE.ConeGeometry(0.15, 0.12, 8), strong ? '#ffb43f' : '#ff632c', {
          at: [0, -0.06, 0],
          line: 1.6,
        })
        .add(rod(0.12, 0.12, 0.04, 8), strong ? '#ffb43f' : '#4a3d60', {
          at: [0, -0.31, 0],
          line: 1.4,
        });
      if (strong)
        for (let i = 0; i < 4; i++) {
          const angle = (i / 4 + 0.125) * Math.PI * 2;
          model.add(rod(0.012, 0.012, 0.24, 4), '#4a3d60', {
            at: [Math.cos(angle) * 0.115, -0.2, Math.sin(angle) * 0.115],
            line: 0,
          });
        }
      const lamp = model.build();
      lamp.scale.setScalar(size);
      halo.scale.setScalar(strong ? 3.6 : 1.9);
      halo.position.y = heart.position.y = -0.2 * size;
      heart.scale.setScalar(strong ? 1.1 : 0.7);
      swing.add(lamp, halo, heart);
      return lamp;
    },
    update(t, lean, speed) {
      swing.rotation.z = lean * 0.4 + Math.sin(t * 2.1) * 0.09;
      swing.rotation.x = Math.sin(t * 2.7) * 0.07 + speed * 0.12;
      light.visible = strong && isNight();
    },
  };
};
