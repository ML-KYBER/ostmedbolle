import { CELL, heightAt } from './surface.mjs';
import { BOX } from './geo.mjs';

const UNITS = 50;
const CORNER_SLOTS = 1 << 24;
const EDGE_SLOTS = 1 << 25;
const SHORTEST = 0.02;
const BEND = 0.18;
const DROP = 0.35;

const weldCorners = roofs => {
  const total = roofs.length / 3;
  const slots = new Int32Array(CORNER_SLOTS).fill(-1);
  const x = new Int32Array(total);
  const y = new Int32Array(total);
  const z = new Int32Array(total);
  const corners = new Int32Array(total);
  let count = 0;
  for (let i = 0; i < total; i++) {
    const px = Math.round(roofs[i * 3] * UNITS);
    const py = Math.round(roofs[i * 3 + 1] * UNITS);
    const pz = Math.round(roofs[i * 3 + 2] * UNITS);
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
  const slots = new Int32Array(EDGE_SLOTS).fill(-1);
  const from = new Int32Array(corners.length);
  const to = new Int32Array(corners.length);
  const first = new Int32Array(corners.length);
  const second = new Int32Array(corners.length);
  const uses = new Uint8Array(corners.length);
  let count = 0;
  for (let i = 0; i < corners.length; i++) {
    const next = i % 3 === 2 ? i - 2 : i + 1;
    const a = Math.min(corners[i], corners[next]);
    const b = Math.max(corners[i], corners[next]);
    const triangle = Math.floor(i / 3);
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
  const i = triangle * 9;
  const ax = roofs[i];
  const ay = roofs[i + 1];
  const az = roofs[i + 2];
  const ux = roofs[i + 3] - ax;
  const uy = roofs[i + 4] - ay;
  const uz = roofs[i + 5] - az;
  const vx = roofs[i + 6] - ax;
  const vy = roofs[i + 7] - ay;
  const vz = roofs[i + 8] - az;
  return (
    az + ((uz * vy - uy * vz) * (x - ax) + (ux * vz - uz * vx) * (y - ay)) / (ux * vy - uy * vx)
  );
};

const cellCentre = (value, start) => (Math.floor((value - start) / CELL) + 0.5) * CELL + start;

export const findEdges = (roofs, heights) => {
  const { x, y, z, corners } = weldCorners(roofs);
  const { count, from, to, first, second, uses } = pairEdges(corners);
  const edges = [];
  const oppositeCorner = (triangle, a, b) => {
    for (let k = triangle * 3; k < triangle * 3 + 3; k++)
      if (corners[k] !== a && corners[k] !== b) return corners[k];
    return -1;
  };
  const isOpenBeside = (triangle, middleX, middleY, outwardsX, outwardsY) => {
    const openX = cellCentre(middleX + outwardsX, BOX.x);
    const openY = cellCentre(middleY + outwardsY, BOX.y);
    return heightAt(heights, openX, openY) < planeAt(roofs, triangle, openX, openY) - DROP;
  };
  for (let edge = 0; edge < count; edge++) {
    if (uses[edge] > 2) continue;
    const a = from[edge];
    const b = to[edge];
    const ax = x[a] / UNITS;
    const ay = y[a] / UNITS;
    const dx = x[b] / UNITS - ax;
    const dy = y[b] / UNITS - ay;
    const length = Math.hypot(dx, dy);
    if (length < SHORTEST) continue;
    const isCrease = uses[edge] === 2;
    const opposite = oppositeCorner(isCrease ? second[edge] : first[edge], a, b);
    if (opposite < 0) continue;
    const ox = x[opposite] / UNITS;
    const oy = y[opposite] / UNITS;
    const side = (dx * (oy - ay) - dy * (ox - ax)) / length;
    const away = side < 0 ? -1 : 1;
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
