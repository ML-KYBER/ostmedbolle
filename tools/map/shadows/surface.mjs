import { BOX } from './geo.mjs';

export const CELL = 0.5;
export const COLUMNS = BOX.width / CELL;
export const ROWS = BOX.height / CELL;

const GROUND_CELL = 10;
const GROUND_COLUMNS = BOX.width / GROUND_CELL;
const GROUND_ROWS = BOX.height / GROUND_CELL;
const HARBOUR_LEVEL = 2;
const LOWEST_GROUND = -2;
const ROOF = { lowest: 2, highest: 115, flattest: 0.04 };

const lowestCorners = triangles => {
  const lowest = new Float32Array(GROUND_COLUMNS * GROUND_ROWS).fill(Infinity);
  for (let i = 0; i < triangles.length; i += 3) {
    const z = triangles[i + 2];
    if (z < LOWEST_GROUND) continue;
    const column = Math.floor((triangles[i] - BOX.x) / GROUND_CELL);
    const row = Math.floor((triangles[i + 1] - BOX.y) / GROUND_CELL);
    const cell = row * GROUND_COLUMNS + column;
    if (z < lowest[cell]) lowest[cell] = z;
  }
  return lowest;
};

const cornersAround = (lowest, column, row, reach) => {
  const found = [];
  const lastRow = Math.min(GROUND_ROWS - 1, row + reach);
  const lastColumn = Math.min(GROUND_COLUMNS - 1, column + reach);
  for (let y = Math.max(0, row - reach); y <= lastRow; y++)
    for (let x = Math.max(0, column - reach); x <= lastColumn; x++) {
      const z = lowest[y * GROUND_COLUMNS + x];
      if (z < Infinity) found.push(z);
    }
  return found;
};

export const findGround = triangles => {
  const lowest = lowestCorners(triangles);
  const ground = new Float32Array(lowest.length).fill(HARBOUR_LEVEL);
  for (let cell = 0; cell < ground.length; cell++) {
    const column = cell % GROUND_COLUMNS;
    const row = Math.floor(cell / GROUND_COLUMNS);
    for (let reach = 2; reach <= 10; reach += 2) {
      const corners = cornersAround(lowest, column, row, reach);
      if (corners.length < 6) continue;
      corners.sort((a, b) => a - b);
      ground[cell] = corners[Math.floor(corners.length * 0.15)];
      break;
    }
  }
  return ground;
};

const groundAt = (ground, x, y) => {
  const u = Math.min(GROUND_COLUMNS - 1.001, Math.max(0, (x - BOX.x) / GROUND_CELL - 0.5));
  const v = Math.min(GROUND_ROWS - 1.001, Math.max(0, (y - BOX.y) / GROUND_CELL - 0.5));
  const column = Math.floor(u);
  const row = Math.floor(v);
  const cell = row * GROUND_COLUMNS + column;
  const along = u - column;
  const lower = ground[cell] * (1 - along) + ground[cell + 1] * along;
  const upper =
    ground[cell + GROUND_COLUMNS] * (1 - along) + ground[cell + GROUND_COLUMNS + 1] * along;
  return lower + (upper - lower) * (v - row);
};

export const findRoofs = (triangles, ground) => {
  const roofs = new Float32Array(triangles.length);
  let length = 0;
  for (let i = 0; i < triangles.length; i += 9) {
    const ax = triangles[i];
    const ay = triangles[i + 1];
    const az = triangles[i + 2];
    const ux = triangles[i + 3] - ax;
    const uy = triangles[i + 4] - ay;
    const uz = triangles[i + 5] - az;
    const vx = triangles[i + 6] - ax;
    const vy = triangles[i + 7] - ay;
    const vz = triangles[i + 8] - az;
    const up = ux * vy - uy * vx;
    const size = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, up);
    if (!size || Math.abs(up) / size < ROOF.flattest) continue;
    const base = groundAt(ground, ax + (ux + vx) / 3, ay + (uy + vy) / 3);
    const top = Math.max(az, az + uz, az + vz) - base;
    if (top < ROOF.lowest || top > ROOF.highest) continue;
    for (let k = 0; k < 9; k++)
      roofs[length++] = k % 3 === 2 ? triangles[i + k] - base : triangles[i + k];
  }
  return roofs.slice(0, length);
};

const fillTriangle = (heights, [ax, ay, az], [bx, by, bz], [cx, cy, cz]) => {
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (!area) return;
  const slopeX = ((bz - az) * (cy - ay) - (cz - az) * (by - ay)) / area;
  const slopeY = ((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) / area;
  const lastRow = Math.min(ROWS - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
  for (let row = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)); row <= lastRow; row++) {
    const y = row + 0.5;
    let left = Infinity;
    let right = -Infinity;
    const cross = (px, py, qx, qy) => {
      if (py <= y === qy <= y) return;
      const x = px + ((y - py) / (qy - py)) * (qx - px);
      if (x < left) left = x;
      if (x > right) right = x;
    };
    cross(ax, ay, bx, by);
    cross(bx, by, cx, cy);
    cross(cx, cy, ax, ay);
    const last = Math.min(COLUMNS - 1, Math.floor(right - 0.5));
    for (let column = Math.max(0, Math.ceil(left - 0.5)); column <= last; column++) {
      const z = Math.round(100 * (az + slopeX * (column + 0.5 - ax) + slopeY * (y - ay)));
      const cell = row * COLUMNS + column;
      if (z > heights[cell]) heights[cell] = z;
    }
  }
};

export const drawHeights = roofs => {
  const heights = new Uint16Array(new SharedArrayBuffer(COLUMNS * ROWS * 2));
  const corner = at => [(roofs[at] - BOX.x) / CELL, (roofs[at + 1] - BOX.y) / CELL, roofs[at + 2]];
  for (let i = 0; i < roofs.length; i += 9)
    fillTriangle(heights, corner(i), corner(i + 3), corner(i + 6));
  return heights;
};

export const cellAt = (x, y) => {
  const column = Math.floor((x - BOX.x) / CELL);
  const row = Math.floor((y - BOX.y) / CELL);
  return column < 0 || row < 0 || column >= COLUMNS || row >= ROWS ? -1 : row * COLUMNS + column;
};

export const heightAt = (heights, x, y) => {
  const cell = cellAt(x, y);
  return cell < 0 ? 0 : heights[cell] / 100;
};
