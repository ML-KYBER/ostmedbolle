const RUN = [
  [34, 12],
  [8, 26],
  [-30, 16],
  [-40, 96],
  [10, 118],
  [50, 62],
];
const RUN_LIFT = [0, 0, 5, 0, 0, 5];

const runFrames = RUN.map((_, i) => ({
  name: `loeb-${i + 1}`,
  w: 1.4,
  h: 1.4,
  anchor: 'feet',
  pose: {
    lean: 14,
    legs: [RUN[(i + 3) % 6], RUN[i]],
    lift: RUN_LIFT[i],
  },
}));

export const poses = [
  ...runFrames,
  {
    name: 'hop-op',
    w: 1.4,
    h: 1.4,
    anchor: 'feet',
    pose: {
      lean: 6,
      legs: [
        [60, 120],
        [40, 90],
      ],
      lift: 4,
    },
  },
  {
    name: 'hop-ned',
    w: 1.4,
    h: 1.4,
    anchor: 'feet',
    pose: {
      lean: 4,
      legs: [
        [-6, 14],
        [22, 8],
      ],
      lift: 0,
    },
  },
  {
    name: 'flyv-1',
    w: 1.4,
    h: 1.4,
    anchor: 'feet',
    pose: {
      lean: 16,
      legs: [
        [-30, 40],
        [-14, 30],
      ],
      lift: 2,
      flame: true,
      mood: 'grin',
    },
  },
  {
    name: 'flyv-2',
    w: 1.4,
    h: 1.4,
    anchor: 'feet',
    pose: {
      lean: 16,
      legs: [
        [-36, 30],
        [-20, 44],
      ],
      lift: 2,
      flame: false,
      mood: 'grin',
    },
  },
  {
    name: 'stoed',
    w: 1.4,
    h: 1.4,
    anchor: 'feet',
    pose: {
      lean: -14,
      legs: [
        [34, 20],
        [-20, 10],
      ],
      lift: 0,
      mood: 'ouch',
      cracked: true,
    },
  },
  {
    name: 'fald',
    w: 1.4,
    h: 1.4,
    anchor: 'feet',
    pose: {
      lean: 0,
      legs: [
        [70, 40],
        [110, 70],
      ],
      lift: 6,
      mood: 'ouch',
      cracked: true,
      turn: -100,
    },
  },
];
