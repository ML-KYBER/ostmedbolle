import { THREE, INK, ball, box, lathe, rod, shapeFrom, tube } from '../kit.js';
import { body, sheet } from '../boats/forms.js';
import { buoys } from './buoys.js';
import { addSack } from './sack.js';

const pin = (points, depth = 0.04) => sheet(shapeFrom(points), { depth });

const wedge = (() => {
  const shape = new THREE.Shape();
  shape.moveTo(-0.42, 0);
  shape.lineTo(0.4, -0.27);
  shape.quadraticCurveTo(0.5, 0, 0.4, 0.27);
  shape.lineTo(-0.42, 0);
  return shape;
})();

export const shapes = {
  ...buoys,
  flaske(model) {
    const lay = shape => {
      shape.rotateZ(-0.95);
      return shape;
    };
    model
      .add(
        lay(
          lathe(
            [
              [0, -0.52],
              [0.22, -0.5],
              [0.235, 0.12],
              [0.1, 0.36],
              [0.1, 0.62],
              [0, 0.62],
            ],
            10,
          ),
        ),
        (x, y, z, nx, ny) => (ny > 0.62 ? '#b9ead0' : '#6fc79c'),
        { at: [0, 0.12, 0], line: 1.8 },
      )
      .add(lay(new THREE.CylinderGeometry(0.245, 0.245, 0.34, 10)), '#fff9ee', {
        at: [-0.13, 0.03, 0],
        line: 1.4,
      })
      .add(lay(new THREE.CylinderGeometry(0.255, 0.255, 0.07, 10)), '#d14e32', {
        at: [-0.13, 0.03, 0],
        line: 0,
      })
      .add(lay(rod(0.085, 0.075, 0.16, 7)), '#b47a3e', { at: [0.57, 0.53, 0], line: 1.4 });
  },
  skive(model) {
    const slice = sheet(wedge, { depth: 0.26, curve: 4 });
    slice.rotateX(-Math.PI / 2);
    model.add(
      slice,
      (x, y, z, nx, ny) => (ny > 0.6 ? '#ffd27a' : nx > 0.6 ? '#dd8a25' : '#ffb43f'),
      {
        at: [0, 0.1, 0],
        turn: [0.16, 0, 0.12],
        line: 2,
      },
    );
    for (const [x, z, size] of [
      [0.2, 0.06, 0.075],
      [-0.02, -0.03, 0.05],
      [0.27, -0.12, 0.04],
    ])
      model.add(new THREE.CylinderGeometry(size, size, 0.02, 8), '#c97a12', {
        at: [x, 0.228 + x * 0.115 - z * 0.16, z],
        turn: [0.16, 0, 0.12],
        line: 0,
      });
    for (const side of [-1, 1])
      for (const [share, size] of [
        [0.45, 0.06],
        [0.75, 0.08],
      ])
        model.add(ball(size, 6, 4), '#c97a12', {
          at: [
            -0.42 + share * 0.82,
            0.08 + share * 0.08 - side * share * 0.045,
            side * share * 0.262,
          ],
          scale: [1, 1, 0.25],
          turn: [0, side * -0.32, 0],
          line: 0,
        });
  },
  hjul(model) {
    const wheel = new THREE.CylinderGeometry(
      0.65,
      0.65,
      0.42,
      18,
      1,
      false,
      0.55,
      Math.PI * 2 - 0.85,
    );
    model.add(wheel, (x, y, z, nx, ny) => (ny > 0.6 ? '#ffd27a' : '#d14e32'), {
      at: [0, 0.12, 0],
      turn: [0.12, 0, 0.1],
      line: 2.2,
    });
    for (const angle of [0.55, 0.55 - 0.85]) {
      const wall = box(0.65, 0.42, 0.012);
      wall.translate(0.325, 0, 0);
      model.add(wall, '#ffb43f', {
        at: [0, 0.12, 0],
        turn: [0.12, angle - Math.PI / 2, 0.1],
        line: 1.4,
      });
    }
    for (const [x, z, size] of [
      [-0.3, 0.1, 0.1],
      [0.1, 0.38, 0.075],
      [-0.1, -0.36, 0.085],
      [0.05, -0.1, 0.05],
    ])
      model.add(new THREE.CylinderGeometry(size, size, 0.02, 8), '#c97a12', {
        at: [x, 0.33 + x * 0.1 - z * 0.12, z],
        turn: [0.12, 0, 0.1],
        line: 0,
      });
  },
  kasse(model) {
    model.add(box(0.8, 0.7, 0.8), '#d9a066', { at: [0, 0.12, 0], turn: [0.12, 0, 0.1], line: 2 });
    for (const [x, y, z, a, b, c] of [
      [0, 0.28, 0, 0.86, 0.12, 0.86],
      [0, -0.28, 0, 0.86, 0.12, 0.86],
    ])
      model.add(box(a, b, c).translate(x, y, z), '#a86a3c', {
        at: [0, 0.12, 0],
        turn: [0.12, 0, 0.1],
        line: 1.6,
      });
    for (const face of [0, 1, 2, 3])
      model.add(
        pin(
          [
            [-0.36, -0.2],
            [-0.26, -0.2],
            [0.36, 0.2],
            [0.26, 0.2],
          ],
          0.03,
        )
          .translate(0, 0, 0.41)
          .rotateY((face * Math.PI) / 2),
        '#a86a3c',
        { at: [0, 0.12, 0], turn: [0.12, 0, 0.1], line: 1.2 },
      );
  },
  toende(model) {
    const lay = shape => shape.rotateZ(Math.PI / 2 - 0.14);
    model.add(
      lay(
        lathe(
          [
            [0, -0.52],
            [0.3, -0.52],
            [0.41, -0.18],
            [0.41, 0.18],
            [0.3, 0.52],
            [0, 0.52],
          ],
          12,
        ),
      ),
      (x, y, z) =>
        Math.floor((Math.atan2(y - x * 0.14, z) / (Math.PI * 2)) * 12 + 12) % 2
          ? '#a86a3c'
          : '#94602f',
      { at: [0, 0.1, 0], line: 2 },
    );
    for (const [at, size] of [
      [-0.3, 0.385],
      [0.3, 0.385],
    ])
      model.add(
        lay(new THREE.CylinderGeometry(size, size, 0.07, 12).translate(0, at, 0)),
        '#4a3d60',
        {
          at: [0, 0.1, 0],
          line: 1.4,
        },
      );
    model.add(ball(0.06, 6, 4), '#ffd27a', { at: [0, 0.51, 0], line: 1.2 });
  },
  saek: model => addSack(model, { lying: true, at: [0, -0.08, 0] }),
  krog(model) {
    model
      .add(
        tube(
          [
            [0, 0.5, 0],
            [0, 0.1, 0],
            [0.02, -0.18, 0],
            [0.2, -0.34, 0],
            [0.4, -0.2, 0],
            [0.42, 0, 0],
          ],
          0.055,
          12,
          5,
        ),
        '#97a1b6',
        { line: 1.8 },
      )
      .add(new THREE.ConeGeometry(0.11, 0.2, 5), '#c3cad8', { at: [0.42, 0.06, 0], line: 1.6 })
      .add(new THREE.TorusGeometry(0.1, 0.035, 5, 9), '#97a1b6', { at: [0, 0.6, 0], line: 1.6 })
      .add(ball(0.15, 8, 6), '#ff632c', { at: [0, 0.34, 0], line: 1.6 });
  },
  and(model) {
    const form = body(
      [
        [-0.34, 0.05, 0.01, 0.01],
        [-0.29, 0.05, 0.16, 0.13, 0.14],
        [-0.05, 0.02, 0.28, 0.17, 0.2],
        [0.2, 0.04, 0.2, 0.15, 0.17],
        [0.4, 0.2, 0.05, 0.05, 0.05],
        [0.42, 0.21, 0.01, 0.01],
      ],
      { sides: 10, parts: 1 },
    );
    model
      .add(form.shape, '#ffd23f', { line: 2 })
      .add(ball(0.18, 9, 6), '#ffd23f', { at: [0, 0.39, -0.17], line: 1.8 })
      .add(new THREE.ConeGeometry(0.075, 0.17, 6), '#ff632c', {
        at: [0, 0.36, -0.38],
        turn: [-Math.PI / 2, 0, 0],
        scale: [1.3, 1, 0.55],
        line: 1.5,
      });
    for (const side of [-1, 1])
      model.add(ball(0.028, 5, 4), INK, { at: [side * 0.125, 0.44, -0.29], line: 0 });
  },
  ring(model) {
    model.add(
      new THREE.TorusGeometry(0.34, 0.12, 7, 16),
      (x, y) =>
        Math.floor((Math.atan2(y, x) / (Math.PI * 2)) * 8 + 8.001) % 2 ? '#fff9ee' : '#ff632c',
      { at: [0, 0.03, 0], turn: [Math.PI / 2 - 0.08, 0, 0], line: 2 },
    );
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2,
        next = angle + Math.PI / 2,
        far = 0.49;
      model.add(
        tube(
          [
            [Math.cos(angle) * 0.45, 0.06, Math.sin(angle) * 0.45],
            [Math.cos(angle + 0.785) * far * 1.08, 0.04, Math.sin(angle + 0.785) * far * 1.08],
            [Math.cos(next) * 0.45, 0.06, Math.sin(next) * 0.45],
          ],
          0.014,
          3,
          3,
        ),
        INK,
        { line: 0 },
      );
    }
  },
};
