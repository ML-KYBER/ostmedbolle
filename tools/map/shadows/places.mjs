import { GRID_TURN, toLocal, toLonLat } from './geo.mjs';
import { CELL, heightAt } from './surface.mjs';
import { isRebuilt } from './areas.mjs';

const RADIANS = Math.PI / 180;
const REACH = 70;
const SIZE = (2 * REACH) / CELL;
const OPEN = 0.5;
const FROM_WALL = 2.5;
const FARTHEST_DOOR = 45;
const HORIZON = { first: 40, last: 320, step: 2, farthest: 700, unitsPerDegree: 4, highest: 60 };

const clearAround = (isWide, column, row, reach) => {
  for (let dy = -reach; dy <= reach; dy++)
    for (let dx = -reach; dx <= reach; dx++) {
      const x = column + dx;
      const y = row + dy;
      if (x >= 0 && y >= 0 && x < SIZE && y < SIZE && dx * dx + dy * dy < reach * reach)
        isWide[y * SIZE + x] = 0;
    }
};

const distanceToWalls = (heights, left, bottom) => {
  const reach = FROM_WALL / CELL;
  const isWide = new Uint8Array(SIZE * SIZE).fill(1);
  for (let row = 0; row < SIZE; row++)
    for (let column = 0; column < SIZE; column++) {
      if (heightAt(heights, left + column * CELL, bottom + row * CELL) < OPEN) continue;
      clearAround(isWide, column, row, reach);
    }
  return isWide;
};

const reachFromOutside = isWide => {
  const isStreet = new Uint8Array(SIZE * SIZE);
  const queue = [];
  const visit = (column, row) => {
    const cell = row * SIZE + column;
    if (column < 0 || row < 0 || column >= SIZE || row >= SIZE) return;
    if (!isWide[cell] || isStreet[cell]) return;
    isStreet[cell] = 1;
    queue.push(cell);
  };
  for (let i = 0; i < SIZE; i++) {
    visit(i, 0);
    visit(i, SIZE - 1);
    visit(0, i);
    visit(SIZE - 1, i);
  }
  while (queue.length) {
    const cell = queue.pop();
    const column = cell % SIZE;
    const row = Math.floor(cell / SIZE);
    visit(column + 1, row);
    visit(column - 1, row);
    visit(column, row + 1);
    visit(column, row - 1);
  }
  return isStreet;
};

const findDoor = (heights, x, y) => {
  const left = x - REACH;
  const bottom = y - REACH;
  const isStreet = reachFromOutside(distanceToWalls(heights, left, bottom));
  let door = null;
  let shortest = FARTHEST_DOOR;
  for (let cell = 0; cell < isStreet.length; cell++) {
    if (!isStreet[cell]) continue;
    const doorX = left + (cell % SIZE) * CELL;
    const doorY = bottom + Math.floor(cell / SIZE) * CELL;
    const distance = Math.hypot(doorX - x, doorY - y);
    if (distance < shortest) [door, shortest] = [[doorX, doorY], distance];
  }
  return door;
};

const measureHorizon = (heights, [x, y]) => {
  const { first, last, step, farthest, unitsPerDegree, highest } = HORIZON;
  const levels = [];
  for (let azimuth = first; azimuth <= last; azimuth += step) {
    const east = Math.sin((azimuth + GRID_TURN) * RADIANS);
    const north = Math.cos((azimuth + GRID_TURN) * RADIANS);
    let slope = 0;
    for (let t = CELL; t < farthest; t += t < 120 ? CELL : 1)
      slope = Math.max(slope, heightAt(heights, x + east * t, y + north * t) / t);
    levels.push(Math.round(Math.min(highest, Math.atan(slope) / RADIANS) * unitsPerDegree));
  }
  return Buffer.from(levels).toString('base64');
};

const hasHouses = (heights, x, y) => {
  for (let dy = -60; dy <= 60; dy += 4)
    for (let dx = -60; dx <= 60; dx += 4) if (heightAt(heights, x + dx, y + dy) > 2) return true;
  return false;
};

export const measurePlaces = (places, heights, corrections = {}) =>
  places.flatMap(({ slug, lat, lon }) => {
    if (isRebuilt(lon, lat) || corrections[slug] === null) return [];
    const [latitude, longitude] = corrections[slug] ?? [lat, lon];
    const [x, y] = toLocal(longitude, latitude);
    if (!hasHouses(heights, x, y)) return [];
    const door = findDoor(heights, x, y);
    if (!door) return [];
    return [{ slug, door: toLonLat(...door), horizon: measureHorizon(heights, door) }];
  });
