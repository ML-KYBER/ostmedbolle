const LEVELS = [
  ['11111111', '11111111', '22222222', '11111111', '11111111'],
  ['...22...', '..2112..', '.211112.', '21111112', '22222222'],
  ['111..2...2..11.', '1..1.22.22.1..1', '111..2.2.2.1..1', '1..1.2...2.1..1', '111..2...2..11.'],
  ['2.2.2.2.', '.1.1.1.1', '1.1.1.1.', '.2.2.2.2', '1.1.1.1.', '33....33'],
  ['.22...22.', '2112.2112', '211111112', '.2111112.', '..21112..', '...212...', '....2....'],
];

export const STEEL = 3;

export const BRICK_KINDS = {
  1: { hp: 1, pts: 10 },
  2: { hp: 2, pts: 15 },
  3: { hp: Infinity, pts: 0 },
};

const GAP = 4;
const MARGIN = 14;
const TOP = 64;

export function layBricks(level, width) {
  const rows = LEVELS[level % LEVELS.length];
  const cols = rows[0].length;
  const brickWidth = (width - 2 * MARGIN - GAP * (cols - 1)) / cols;
  const brickHeight = cols > 10 ? 14 : 17;
  return rows.flatMap((row, j) =>
    [...row].flatMap((cell, i) => {
      if (cell === '.') return [];
      const kind = +cell;
      return {
        x: MARGIN + i * (brickWidth + GAP),
        y: TOP + j * (brickHeight + GAP),
        w: brickWidth,
        h: brickHeight,
        t: kind,
        hp: BRICK_KINDS[kind].hp,
        hit: 0,
        dead: false,
      };
    }),
  );
}
