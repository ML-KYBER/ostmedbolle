import { THREE, box, shapeFrom, slab } from '../kit.js';
import { pairs, within } from './shapes.js';

const TOWN = pairs([
  0, 0, 20, 1, 50, 20, 70, 20, 99, 0, 120, 15, 135, 45, 165, 45, 180, 15, 195, 0, 210, 14, 210, 110,
  226, 118, 250, 118, 264, 114, 266, 14, 283, 0, 299, 20, 314, 55, 345, 54, 360, 20, 380, 0, 400,
  10, 415, 35, 445, 35, 460, 10, 475, 0, 505, 0, 520, 13, 520, 66, 531, 80, 543, 85, 553, 85, 570,
  80, 580, 67, 580, 14, 595, 0, 625, 0, 640, 20, 653, 40, 678, 40, 693, 52, 703, 90, 706, 105, 708,
  165, 712, 210, 716, 165, 718, 105, 724, 90, 732, 52, 746, 40, 769, 40, 780, 20, 795, 0, 825, 0,
  840, 10, 855, 35, 885, 35, 900, 10, 920, 0, 940, 12, 955, 40, 985, 40, 1000, 13, 1020, 0, 1040,
  12, 1045, 70, 1065, 105, 1100, 126, 1140, 126, 1175, 105, 1195, 70, 1200, 12, 1215, 0, 1245, 0,
  1260, 20, 1280, 40, 1300, 20, 1315, 0, 1330, 15, 1330, 105, 1336, 128, 1361, 124, 1367, 160, 1371,
  180, 1376, 160, 1380, 127, 1380, 13, 1392, 0, 1430, 14, 1431, 80, 1434, 13, 1445, 0, 1480, 17,
  1480, 100, 1495, 104, 1585, 127, 1600, 110, 1586, 87, 1486, 69, 1486, 17, 1500, 0, 1600, 0,
]);
const STONE = '#aebcd6';
const STONE_DARK = '#9dadca';
const TOWERS = [
  [-11, 4.6, 15, '#c9a0a0', 6.4],
  [-3.4, 3.6, 12.4, '#9db4d8', 4.6],
  [8.4, 4, 17.4, '#c9a0a0', 6],
  [13.6, 2.8, 11, '#a99cc4', 4],
];

export const skyline = model => {
  const shape = shapeFrom([[0, -26], ...TOWN.map(([x, y]) => [x + 0.01 * y, y]), [1600, -26]]);
  model.add(new THREE.ShapeGeometry(shape), '#c0cfe2', {
    at: [-68, 1.6, -52],
    scale: 0.085,
    line: 0,
  });
  const castle = within(model, { at: [16, 1, -44] });
  castle.add(box(24, 9.6, 0.6), STONE, { at: [1.4, 4.4, 0], line: 0 });
  for (let i = 0; i < 8; i++)
    castle.add(box(1.4, 1.1, 0.6), STONE, { at: [-8.8 + i * 2.9, 9.6, 0], line: 0 });
  for (const [x, wide, tall, roof, peak] of TOWERS) {
    castle.add(box(wide, tall, 0.9), x > 0 ? STONE_DARK : '#b8c5dc', {
      at: [x, tall / 2 - 1, 0.3],
      line: 0,
    });
    castle.add(
      slab(shapeFrom(pairs([-wide * 0.68, 0, wide * 0.68, 0, 0.12, peak, -0.12, peak])), 1.1),
      roof,
      { at: [x, tall - 1, 0.3], line: 0 },
    );
    castle.add(box(0.14, 2, 0.14), STONE_DARK, { at: [x, tall + peak - 0.6, 0.3], line: 0 });
    castle.add(slab(shapeFrom(pairs([0, 0, 1.7, 0.5, 0, 1])), 0.1), roof, {
      at: [x, tall + peak - 0.7, 0.3],
      line: 0,
    });
  }
  castle.add(
    slab(shapeFrom(pairs([-2, 0, 2, 0, 2, 3, 1.5, 4.4, 0, 5.1, -1.5, 4.4, -2, 3])), 1.2),
    '#e0c79a',
    { at: [2.6, -0.4, 0.1], line: 0 },
  );
  model.add(box(150, 3.4, 5), '#b3c2d8', { at: [0, -0.2, -50], line: 0 });
};

export const townLights = model => {
  for (const [x, y] of pairs([
    -11.8, 9, -10.2, 6, -3.4, 8, 8.4, 13, 7.6, 9, 9.2, 6, 13.6, 7, 0.4, 7.4, 4.8, 7.4,
  ]))
    model.add(box(0.6, 1.1, 0.2), '#ffe08a', { at: [x + 16, y, -43.2], line: 0, lamp: true });
  for (const [x, y] of pairs([
    -48, 7, -47, 4.6, -22, 5, -19.8, 3.4, 24, 8, 28, 6, 46, 7.4, 47.4, 4.4, -30, 3,
  ]))
    model.add(box(0.7, 0.9, 0.2), '#ffd98a', { at: [x, y, -51], line: 0, lamp: true });
};
