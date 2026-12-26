import { decodeEdges } from '../../../site/kort/js/sun/shade-edges.js';
import { BOX, fromMercator, toLocal } from './geo.mjs';
import { heightAt } from './surface.mjs';
import { EXTENT, HEIGHT_UNITS, ZOOM } from './tiles.mjs';

const RADIANS = Math.PI / 180;
const TALLEST = 115;
const CELL = 10;
const COLUMNS = BOX.width / CELL;
const ROWS = BOX.height / CELL;
const POINTS = 1500;
const QUARTER_SIZE = 500;
const SUNS = [
  ['19 Dec 12:00', 10.9, 179],
  ['1 Feb 13:00', 17, 193],
  ['21 Mar 15:00', 28.6, 227],
  ['21 Jun 12:00', 56, 160],
  ['21 Jun 17:30', 31, 264],
  ['21 Jun 20:00', 11, 293],
  ['15 Sep 09:00', 22, 113],
];
const QUARTERS = {
  Norrebro: [7600, 17300],
  'Indre by': [10200, 16000],
  Vesterbro: [8300, 14900],
  Osterbro: [10000, 18800],
  Frederiksberg: [7200, 16100],
  Amager: [11500, 14700],
  Valby: [5200, 13900],
  Christianshavn: [11000, 15100],
};

const openPoints = heights => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Object.entries(QUARTERS).flatMap(([quarter, [left, bottom]]) => {
    const points = [];
    while (points.length < POINTS) {
      const x = left + random() * QUARTER_SIZE;
      const y = bottom + random() * QUARTER_SIZE;
      if (!heightAt(heights, x, y)) points.push({ quarter, x, y });
    }
    return points;
  });
};

const edgesInMetres = tiles => {
  const edges = [];
  for (const { column, row, bytes } of tiles) {
    const values = decodeEdges(bytes);
    for (let i = 0; i < values.length; i += 3) {
      const [x, y] = toLocal(
        ...fromMercator(
          (column + values[i] / EXTENT) / 2 ** ZOOM,
          (row + values[i + 1] / EXTENT) / 2 ** ZOOM,
        ),
      );
      edges.push(x, y, values[i + 2] / HEIGHT_UNITS);
    }
  }
  return Float64Array.from(edges);
};

const sortIntoCells = edges => {
  const cells = new Map();
  for (let i = 0; i < edges.length; i += 6) {
    const [ax, ay, , bx, by] = edges.subarray(i, i + 6);
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 3) + 1;
    let previous = -1;
    for (let step = 0; step <= steps; step++) {
      const column = Math.floor((ax + ((bx - ax) * step) / steps - BOX.x) / CELL);
      const row = Math.floor((ay + ((by - ay) * step) / steps - BOX.y) / CELL);
      const cell = row * COLUMNS + column;
      if (cell === previous) continue;
      previous = cell;
      if (!cells.has(cell)) cells.set(cell, []);
      cells.get(cell).push(i);
    }
  }
  return cells;
};

const isShadedByModel = (heights, { x, y }, east, north, rise) => {
  for (let t = 0.25; t < TALLEST / rise; t += 0.25)
    if (heightAt(heights, x + east * t, y + north * t) > t * rise) return true;
  return false;
};

const isShadedByEdges = (edges, cells, { x, y }, east, north, rise) => {
  const seen = new Set();
  const isHit = i => {
    const ax = edges[i] - x;
    const ay = edges[i + 1] - y;
    const ux = edges[i + 3] - edges[i];
    const uy = edges[i + 4] - edges[i + 1];
    const across = east * uy - north * ux;
    if (Math.abs(across) < 1e-9) return false;
    const distance = (ax * uy - ay * ux) / across;
    const share = (ax * north - ay * east) / across;
    return (
      distance > 0 &&
      share > -0.02 &&
      share < 1.02 &&
      edges[i + 2] + (edges[i + 5] - edges[i + 2]) * share >= distance * rise
    );
  };
  for (let t = 0; t < TALLEST / rise; t += 4) {
    const column = Math.floor((x + east * t - BOX.x) / CELL);
    const row = Math.floor((y + north * t - BOX.y) / CELL);
    for (let v = row - 1; v <= row + 1; v++)
      for (let u = column - 1; u <= column + 1; u++) {
        const cell = v * COLUMNS + u;
        if (u < 0 || v < 0 || u >= COLUMNS || v >= ROWS || seen.has(cell)) continue;
        seen.add(cell);
        if (cells.get(cell)?.some(isHit)) return true;
      }
  }
  return false;
};

export const checkTiles = (tiles, heights) => {
  const points = openPoints(heights);
  const edges = edgesInMetres(tiles);
  const cells = sortIntoCells(edges);
  const wrongByQuarter = Object.fromEntries(Object.keys(QUARTERS).map(name => [name, 0]));
  const percent = (wrong, total) => `${(100 - (100 * wrong) / total).toFixed(2)} %`;
  let wrongInAll = 0;
  for (const [name, altitude, azimuth] of SUNS) {
    const east = Math.sin(azimuth * RADIANS);
    const north = Math.cos(azimuth * RADIANS);
    const rise = Math.tan(altitude * RADIANS);
    let light = 0;
    let shade = 0;
    for (const point of points) {
      const expected = isShadedByModel(heights, point, east, north, rise);
      const drawn = isShadedByEdges(edges, cells, point, east, north, rise);
      if (expected === drawn) continue;
      wrongByQuarter[point.quarter]++;
      if (expected) light++;
      else shade++;
    }
    wrongInAll += light + shade;
    console.log(
      `  ${name}: ${percent(light + shade, points.length)} the same, ${light} too light, ${shade} too dark`,
    );
  }
  for (const [quarter, wrong] of Object.entries(wrongByQuarter))
    console.log(`  ${quarter}: ${percent(wrong, POINTS * SUNS.length)}`);
  console.log(`  overall: ${percent(wrongInAll, points.length * SUNS.length)}`);
};
