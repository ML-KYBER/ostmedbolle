import { CELL, heightAt } from './surface.mjs';
import { BOX } from './geo.mjs';

const UNITS = 50;
const CORNER_SLOTS = 1 << 24;
const EDGE_SLOTS = 1 << 25;
const SHORTEST = 0.02;
const BEND = 0.18;
const DROP = 0.35;

const weldCorners = roofs => {
  const total = roofs.length / 3,
    slots = new Int32Array(CORNER_SLOTS).fill(-1),
    x = new Int32Array(total),
    y = new Int32Array(total),
    z = new Int32Array(total),
    corners = new Int32Array(total);
  let count = 0;
  for (let i = 0; i < total; i++) {
    const px = Math.round(roofs[i * 3] * UNITS),
      py = Math.round(roofs[i * 3 + 1] * UNITS),
      pz = Math.round(roofs[i * 3 + 2] * UNITS);
    let slot = (Math.imul(px, 73856093) ^ Math.imul(py, 19349663) ^ Math.imul(pz, 83492791)) >>> 8;
    for (; ; slot = (slot + 1) & (CORNER_SLOTS - 1)) {
      const known = slots[slot];
      if (known < 0) {
        slots[slot] = count;
        x[count] = px;
        y[count] = py;
        z[count] = pz;
        corners[i] = count++;
        break;
      }
      if (x[known] === px && y[known] === py && z[known] === pz) {
        corners[i] = known;
        break;
      }
    }
  }
  return { x, y, z, corners };
};

const pairEdges = corners => {
  const slots = new Int32Array(EDGE_SLOTS).fill(-1),
    from = new Int32Array(corners.length),
    to = new Int32Array(corners.length),
    first = new Int32Array(corners.length),
    second = new Int32Array(corners.length),
    uses = new Uint8Array(corners.length);
  let count = 0;
  for (let i = 0; i < corners.length; i++) {
    const next = i % 3 === 2 ? i - 2 : i + 1,
      a = Math.min(corners[i], corners[next]),
      b = Math.max(corners[i], corners[next]),
      triangle = Math.floor(i / 3);
    if (a === b) continue;
    let slot = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) >>> 7;
    for (; ; slot = (slot + 1) & (EDGE_SLOTS - 1)) {
      const known = slots[slot];
      if (known < 0) {
        slots[slot] = count;
        from[count] = a;
        to[count] = b;
        first[count] = triangle;
        uses[count++] = 1;
        break;
      }
      if (from[known] === a && to[known] === b) {
        if (uses[known] === 1) second[known] = triangle;
        if (uses[known] < 3) uses[known]++;
        break;
      }
    }
  }
  return { count, from, to, first, second, uses };
};

const planeAt = (roofs, triangle, x, y) => {
  const i = triangle * 9,
    ax = roofs[i],
    ay = roofs[i + 1],
    az = roofs[i + 2],
    ux = roofs[i + 3] - ax,
    uy = roofs[i + 4] - ay,
    uz = roofs[i + 5] - az,
    vx = roofs[i + 6] - ax,
    vy = roofs[i + 7] - ay,
    vz = roofs[i + 8] - az;
  return (
    az + ((uz * vy - uy * vz) * (x - ax) + (ux * vz - uz * vx) * (y - ay)) / (ux * vy - uy * vx)
  );
};

const cellCentre = (value, start) => (Math.floor((value - start) / CELL) + 0.5) * CELL + start;

export const findEdges = (roofs, heights) => {
  const { x, y, z, corners } = weldCorners(roofs),
    { count, from, to, first, second, uses } = pairEdges(corners),
    edges = [];
  const oppositeCorner = (triangle, a, b) => {
    for (let k = triangle * 3; k < triangle * 3 + 3; k++)
      if (corners[k] !== a && corners[k] !== b) return corners[k];
    return -1;
  };
  const isOpenBeside = (triangle, middleX, middleY, outwardsX, outwardsY) => {
    const openX = cellCentre(middleX + outwardsX, BOX.x),
      openY = cellCentre(middleY + outwardsY, BOX.y);
    return heightAt(heights, openX, openY) < planeAt(roofs, triangle, openX, openY) - DROP;
  };
  for (let edge = 0; edge < count; edge++) {
    if (uses[edge] > 2) continue;
    const a = from[edge],
      b = to[edge],
      ax = x[a] / UNITS,
      ay = y[a] / UNITS,
      dx = x[b] / UNITS - ax,
      dy = y[b] / UNITS - ay,
      length = Math.hypot(dx, dy);
    if (length < SHORTEST) continue;
    const isCrease = uses[edge] === 2,
      opposite = oppositeCorner(isCrease ? second[edge] : first[edge], a, b);
    if (opposite < 0) continue;
    const ox = x[opposite] / UNITS,
      oy = y[opposite] / UNITS,
      side = (dx * (oy - ay) - dy * (ox - ax)) / length,
      away = side < 0 ? -1 : 1;
    const castsShadow = isCrease
      ? Math.abs(side) < SHORTEST ||
        planeAt(roofs, first[edge], ox, oy) - z[opposite] / UNITS > BEND * Math.abs(side)
      : isOpenBeside(
          first[edge],
          ax + dx / 2,
          ay + dy / 2,
          (dy / length) * away,
          (-dx / length) * away,
        );
    if (castsShadow) edges.push(ax, ay, z[a] / UNITS, x[b] / UNITS, y[b] / UNITS, z[b] / UNITS);
  }
  return Float64Array.from(edges);
};
