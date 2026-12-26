import { BOX } from './geo.mjs';

const CELL = 5;
const COLUMNS = Math.ceil(BOX.width / CELL);
const ROWS = Math.ceil(BOX.height / CELL);
const SIDEWAYS = 0.2;
const UPWARDS = 0.25;
const GAP = 0.35;
const REACH = 0.3;
const ROUNDS = 4;

const clamp = (value, last) => Math.min(last, Math.max(0, value));

const cellOf = (x, y) =>
  clamp(Math.floor((y - BOX.y) / CELL), ROWS - 1) * COLUMNS +
  clamp(Math.floor((x - BOX.x) / CELL), COLUMNS - 1);

class LineIndex {
  heads = new Int32Array(COLUMNS * ROWS).fill(-1);
  lines = [];
  nexts = [];
  found = [];
  stamp = 0;

  constructor(capacity) {
    this.stamps = new Int32Array(capacity);
  }

  add(line, ax, ay, bx, by) {
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 2));
    let previous = -1;
    for (let step = 0; step <= steps; step++) {
      const cell = cellOf(ax + ((bx - ax) * step) / steps, ay + ((by - ay) * step) / steps);
      if (cell === previous) continue;
      previous = cell;
      this.lines.push(line);
      this.nexts.push(this.heads[cell]);
      this.heads[cell] = this.lines.length - 1;
    }
  }

  near(...points) {
    this.found.length = 0;
    this.stamp++;
    for (const [x, y] of points)
      for (const dx of [-REACH, REACH])
        for (const dy of [-REACH, REACH]) this.collect(cellOf(x + dx, y + dy));
    return this.found;
  }

  collect(cell) {
    for (let entry = this.heads[cell]; entry >= 0; entry = this.nexts[entry]) {
      const line = this.lines[entry];
      if (this.stamps[line] === this.stamp) continue;
      this.stamps[line] = this.stamp;
      this.found.push(line);
    }
  }
}

const longestFirst = edges => {
  const count = edges.length / 6;
  const lengths = new Float32Array(count);
  const order = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    order[i] = i;
    lengths[i] = Math.hypot(edges[i * 6 + 3] - edges[i * 6], edges[i * 6 + 4] - edges[i * 6 + 1]);
  }
  return order.sort((a, b) => lengths[b] - lengths[a]);
};

const joinOnce = edges => {
  const joined = new Float64Array(edges.length);
  const index = new LineIndex(edges.length / 6);
  let count = 0;

  const absorb = (line, p, q) => {
    const at = line * 6;
    const ax = joined[at];
    const ay = joined[at + 1];
    const az = joined[at + 2];
    const length = Math.hypot(joined[at + 3] - ax, joined[at + 4] - ay);
    const ux = (joined[at + 3] - ax) / length;
    const uy = (joined[at + 4] - ay) / length;
    const slope = (joined[at + 5] - az) / length;
    const distanceAlong = ([x, y, z]) => {
      const along = (x - ax) * ux + (y - ay) * uy;
      return Math.abs((x - ax) * uy - (y - ay) * ux) > SIDEWAYS ||
        Math.abs(az + slope * along - z) > UPWARDS
        ? NaN
        : along;
    };
    const start = distanceAlong(p);
    const end = distanceAlong(q);
    if (!(Math.min(start, end) <= length + GAP && Math.max(start, end) >= -GAP)) return false;
    const [low, high] = start < end ? [p, q] : [q, p];
    if (Math.min(start, end) < -0.01) {
      index.add(line, low[0], low[1], ax, ay);
      joined.set(low, at);
    }
    if (Math.max(start, end) > length + 0.01) {
      index.add(line, joined[at + 3], joined[at + 4], high[0], high[1]);
      joined.set(high, at + 3);
    }
    return true;
  };

  for (const edge of longestFirst(edges)) {
    const p = edges.slice(edge * 6, edge * 6 + 3);
    const q = edges.slice(edge * 6 + 3, edge * 6 + 6);
    if (index.near(p, q).some(line => absorb(line, p, q))) continue;
    joined.set(p, count * 6);
    joined.set(q, count * 6 + 3);
    index.add(count++, p[0], p[1], q[0], q[1]);
  }
  return joined.slice(0, count * 6);
};

export const joinEdges = edges => {
  let current = edges;
  for (let round = 0; round < ROUNDS; round++) {
    const before = current.length;
    current = joinOnce(current);
    if (current.length > before * 0.97) break;
  }
  return current;
};
