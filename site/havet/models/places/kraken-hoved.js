import { INK, THREE, ball, createModel, lathe, shapeFrom, slab, tube } from '../kit.js';
import { fingers, land, pairs } from './shapes.js';

const MOODS = {
  vred: { tilt: 0.62, lift: -0.42, lid: 0.5, pupil: 0.56, wet: 0.5, tremble: 0.02, mouth: 0 },
  forskraekket: { tilt: -0.3, lift: 0.5, lid: 0, pupil: 0.55, wet: 1, tremble: 0.07, mouth: 1 },
  trist: { tilt: -0.5, lift: 0.12, lid: 0.3, pupil: 1.18, wet: 1.5, tremble: 0.015, mouth: 2 },
  glad: { tilt: -0.14, lift: 0.4, lid: 0.04, pupil: 1.22, wet: 1.4, tremble: 0, mouth: 3 },
};
const EYE = { x: 1.08, y: 3.05, z: 1.78, size: 0.98 };

const face = () => {
  const model = createModel(),
    wobble = angle => 1 + 0.05 * Math.sin(angle * 3 + 1) + 0.03 * Math.sin(angle * 7);
  model.add(
    land(
      pairs([0.5, 4.95, 1.5, 4.55, 2.2, 3.7, 2.42, 2.6, 2.5, 1.5, 2.8, 0.7, 3.5, 0.15, 4.1, -0.7]),
      wobble,
      26,
    ),
    '#ffb43f',
    { line: 2.8 },
  );
  model.add(
    land(
      [
        [0.4, 5.12],
        [1.2, 4.92],
        [1.9, 4.42],
        [2.36, 3.7],
        [
          angle => 2.5 + 0.12 * fingers(angle, 6, 0.4),
          angle =>
            3.25 -
            2 * fingers(angle, 6, 0.4) * (1 - 0.8 * Math.pow(Math.max(0, Math.sin(angle)), 3)),
        ],
        [
          2.2,
          angle =>
            3.3 -
            2 * fingers(angle, 6, 0.4) * (1 - 0.8 * Math.pow(Math.max(0, Math.sin(angle)), 3)),
        ],
      ],
      wobble,
      46,
    ),
    '#ffd27a',
    { line: 2.2 },
  );
  model.add(
    land(
      [
        [3, 0.42],
        [angle => 4.2 + 1.2 * fingers(angle, 7, 1), 0.16],
        [angle => 4.6 + 1.3 * fingers(angle, 7, 1), -0.5],
      ],
      undefined,
      34,
    ),
    '#ffc55c',
    { line: 2 },
  );
  for (const [angle, y, size] of [
    [0.12, 2.2, 0.42],
    [-0.42, 3.1, 0.3],
    [0.62, 1.05, 0.26],
    [2.98, 1.9, 0.36],
    [3.5, 2.8, 0.44],
    [2.52, 0.95, 0.24],
    [4.4, 2.3, 0.5],
    [5.1, 1.4, 0.32],
  ]) {
    const far = (y > 2.4 ? 2.36 : 2.42) * wobble(angle) + (y < 1.2 ? 0.25 : 0);
    model.add(ball(size, 9, 5).scale(1, 0.92, 0.22), '#c97a12', {
      at: [Math.cos(angle) * far, y, Math.sin(angle) * far],
      turn: [-0.08, Math.PI / 2 - angle, 0],
      line: 1.8,
    });
  }
  for (const side of [-1, 1]) {
    model.add(ball(EYE.size, 13, 9), '#fffdf6', { at: [side * EYE.x, EYE.y, EYE.z], line: 2.4 });
    model.add(ball(0.4, 9, 5).scale(1, 0.62, 0.2), '#ff8a5c', {
      at: [side * 1.78, 1.72, 1.84],
      turn: [-0.05, side * 0.72, 0],
      line: 0,
    });
  }
  return model.build();
};

const pupil = () =>
  createModel()
    .add(ball(0.52, 13, 8).scale(1, 1.08, 0.26), INK, { line: 0 })
    .add(ball(0.19, 8, 5).scale(1, 1, 0.3), '#ffffff', {
      at: [-0.19, 0.24, 0.12],
      line: 0,
      lamp: true,
    })
    .add(ball(0.1, 7, 4).scale(1, 1, 0.3), '#ffffff', {
      at: [0.2, -0.2, 0.13],
      line: 0,
      lamp: true,
    })
    .build();

const lid = () => {
  const cap = new THREE.SphereGeometry(EYE.size * 1.06, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  return createModel().add(cap, '#ffc55c', { line: 2 }).build();
};

const brow = side =>
  createModel()
    .add(
      tube(
        [
          [-0.95, -0.12, -0.1],
          [-0.3, 0.12, 0.14],
          [0.4, 0.12, 0.1],
          [0.98, -0.16, -0.22],
        ].map(([x, y, z]) => [x * side, y, z]),
        0.2,
        8,
        6,
      ),
      '#c97a12',
      { line: 2 },
    )
    .build();

const mouths = () => [
  createModel()
    .add(
      slab(
        shapeFrom(
          pairs([
            -1.05, -0.3, -0.6, 0.14, 0, 0.26, 0.6, 0.14, 1.05, -0.3, 0.8, -0.62, 0.4, -0.5, 0,
            -0.68, -0.4, -0.5, -0.8, -0.62,
          ]),
        ),
        0.3,
      ),
      '#6b2a14',
      { line: 2.4 },
    )
    .add(slab(shapeFrom(pairs([-0.62, 0.1, -0.36, 0.18, -0.46, -0.22])), 0.36), '#fff9ee', {
      line: 1.4,
    })
    .add(slab(shapeFrom(pairs([0.36, 0.18, 0.62, 0.1, 0.46, -0.22])), 0.36), '#fff9ee', {
      line: 1.4,
    })
    .build(),
  createModel()
    .add(ball(0.3, 11, 6).scale(1, 1.25, 0.4), '#6b2a14', { line: 2.4 })
    .build(),
  createModel()
    .add(
      tube(
        [
          [-0.55, -0.24, -0.06],
          [-0.3, 0.02, 0.03],
          [0, 0.09, 0.05],
          [0.3, 0.02, 0.03],
          [0.55, -0.24, -0.06],
        ],
        0.085,
        10,
        5,
      ),
      INK,
      { line: 0 },
    )
    .add(
      tube(
        [
          [-0.24, -0.34, 0.02],
          [0, -0.28, 0.05],
          [0.24, -0.34, 0.02],
        ],
        0.05,
        5,
        4,
      ),
      '#dd8a25',
      { line: 0 },
    )
    .build(),
  createModel()
    .add(
      slab(
        shapeFrom(
          pairs([
            -0.72, 0.22, -0.4, 0.12, 0, 0.08, 0.4, 0.12, 0.72, 0.22, 0.56, -0.28, 0.24, -0.52,
            -0.24, -0.52, -0.56, -0.28,
          ]),
        ),
        0.3,
      ),
      '#6b2a14',
      { line: 2.2 },
    )
    .add(ball(0.32, 9, 5).scale(1, 0.6, 0.6), '#ff7f6a', { at: [0, -0.34, 0.06], line: 0 })
    .build(),
];

const drop = () =>
  createModel()
    .add(lathe(pairs([0, -0.2, 0.17, -0.12, 0.2, 0.02, 0.09, 0.26, 0, 0.42]), 8), '#a8def8', {
      line: 1.8,
    })
    .build();

export const buildHead = () => {
  const group = new THREE.Group(),
    body = new THREE.Group(),
    looks = mouths(),
    eyes = [-1, 1].map(side => {
      const hinge = new THREE.Group(),
        dot = pupil(),
        cover = lid(),
        arch = brow(side),
        tear = drop();
      hinge.position.set(side * EYE.x, EYE.y, EYE.z);
      hinge.add(dot, cover);
      body.add(hinge, arch, tear);
      return { side, hinge, dot, cover, arch, tear };
    }),
    now = { ...MOODS.vred };
  body.add(face(), ...looks);
  for (const mouth of looks) {
    mouth.position.set(0, 1.42, 2.62);
    mouth.rotation.x = -0.1;
  }
  group.add(body);
  let up = 0,
    goal = MOODS.vred,
    fresh = true;

  return {
    group,
    set(rise, mood = 'vred') {
      up = rise;
      goal = MOODS[mood] || MOODS.vred;
    },
    update(t, dt) {
      group.visible = up > 0.005;
      if (!group.visible) {
        fresh = true;
        return;
      }
      const ease = fresh ? 1 : Math.min(1, (dt || 0.016) * 7),
        sad = goal === MOODS.trist,
        glad = goal === MOODS.glad;
      fresh = false;
      now.tilt += (goal.tilt - now.tilt) * ease;
      now.lift += (goal.lift - now.lift) * ease;
      now.lid += (goal.lid - now.lid) * ease;
      now.pupil += (goal.pupil - now.pupil) * ease;
      now.tremble += (goal.tremble - now.tremble) * ease;
      const breath = Math.sin(t * 1.5);
      group.position.y = -6.4 * (1 - up) + 0.1 * breath * up;
      body.position.x = now.tremble * Math.sin(t * 31);
      body.rotation.z = (glad ? 0.09 : 0.035) * Math.sin(t * (glad ? 3 : 0.9));
      body.rotation.x = sad ? 0.07 : 0;
      body.scale.set(1 + 0.012 * breath, 1 - 0.014 * breath, 1 + 0.012 * breath);
      const blink = t % 4.3 < 0.13 && goal !== MOODS.forskraekket ? 1 : 0,
        gaze = sad ? -0.2 : 0.02,
        aside = 0.12 * Math.sin(t * 0.7);
      for (let i = 0; i < 2; i++) {
        const { side, dot, cover, arch, tear } = eyes[i];
        dot.position.set(-side * 0.17 + aside, gaze, 0.93 - 0.35 * gaze * gaze);
        dot.rotation.set(-gaze, -side * 0.17 + aside, 0);
        dot.scale.set(now.pupil, now.pupil, 1);
        cover.rotation.set(-0.72 + 1.5 * Math.max(now.lid, blink), 0, side * now.tilt * 0.45);
        arch.position.set(side * (EYE.x + 0.04), EYE.y + 1.06 + now.lift * 0.5, EYE.z + 0.52);
        arch.rotation.set(-0.35, 0, side * now.tilt);
        tear.visible = sad;
        if (sad) {
          const fall = (t * 0.42 + i * 0.47) % 1;
          tear.position.set(side * (1.35 + 0.35 * fall), 2.15 - 2 * fall * fall, 2.52 + 0.5 * fall);
          tear.scale.setScalar(Math.min(1, fall * 5) * 1.15);
        }
      }
      for (let i = 0; i < looks.length; i++) looks[i].visible = i === goal.mouth;
      looks[1].scale.setScalar(1 + 0.1 * Math.sin(t * 13));
      looks[0].scale.set(1.3, 1.45 + 0.16 * Math.sin(t * 2.6), 1.2);
    },
  };
};
