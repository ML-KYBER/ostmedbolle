import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { toLonLat, toMercator } from './geo.mjs';

export const ZOOM = 15;
export const EXTENT = 4096;
export const HEIGHT_UNITS = 10;

const TILES = 2 ** ZOOM;
const NEIGHBOURHOOD = 64;
const HEADER_LENGTH = 127;

const toTileUnits = (x, y) => toMercator(...toLonLat(x, y)).map(value => value * TILES);

const groupByTile = edges => {
  const tiles = new Map();
  for (let i = 0; i < edges.length; i += 6) {
    const a = toTileUnits(edges[i], edges[i + 1]);
    const b = toTileUnits(edges[i + 3], edges[i + 4]);
    const column = Math.floor((a[0] + b[0]) / 2);
    const row = Math.floor((a[1] + b[1]) / 2);
    const key = `${column}/${row}`;
    const toEnd = ([x, y], height) => [
      Math.round((x - column) * EXTENT),
      Math.round((y - row) * EXTENT),
      Math.round(height * HEIGHT_UNITS),
    ];
    if (!tiles.has(key)) tiles.set(key, { column, row, edges: [] });
    tiles.get(key).edges.push([toEnd(a, edges[i + 2]), toEnd(b, edges[i + 5])]);
  }
  return [...tiles.values()];
};

const chainByNearestEnd = edges => {
  const cells = new Map();
  const cellKey = (x, y) => x * 4096 + y;
  const used = new Uint8Array(edges.length);
  const chain = [];
  edges.forEach((ends, edge) =>
    ends.forEach(([x, y], end) => {
      const key = cellKey(Math.floor(x / NEIGHBOURHOOD), Math.floor(y / NEIGHBOURHOOD));
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push([edge, end]);
    }),
  );
  const inRows = edges
    .map((_, edge) => edge)
    .sort(
      (a, b) =>
        Math.floor(edges[a][0][1] / 256) - Math.floor(edges[b][0][1] / 256) ||
        edges[a][0][0] - edges[b][0][0],
    );
  let [x, y, height] = [0, 0, 0];
  let scanned = 0;
  const nearestEnd = () => {
    const column = Math.floor(x / NEIGHBOURHOOD);
    const row = Math.floor(y / NEIGHBOURHOOD);
    let best = null;
    let shortest = Infinity;
    for (let u = column - 1; u <= column + 1; u++)
      for (let v = row - 1; v <= row + 1; v++)
        for (const candidate of cells.get(cellKey(u, v)) ?? []) {
          const [edge, end] = candidate;
          if (used[edge]) continue;
          const [px, py, pz] = edges[edge][end];
          const distance = Math.abs(px - x) + Math.abs(py - y) + Math.abs(pz - height) * 0.3;
          if (distance < shortest) [best, shortest] = [candidate, distance];
        }
    if (best) return best;
    while (used[inRows[scanned]]) scanned++;
    return [inRows[scanned], 0];
  };
  while (chain.length < edges.length) {
    const [edge, end] = nearestEnd();
    const ends = end ? [edges[edge][1], edges[edge][0]] : edges[edge];
    used[edge] = 1;
    chain.push(ends);
    [x, y, height] = ends[1];
  }
  return chain;
};

const pushNumber = (bytes, value) => {
  while (value > 127) {
    bytes.push((value % 128) | 128);
    value = Math.floor(value / 128);
  }
  bytes.push(value);
};

const encodeEdges = edges => {
  const values = chainByNearestEnd(edges).flat(2);
  const bytes = [];
  pushNumber(bytes, edges.length);
  for (let column = 0; column < 6; column++)
    for (let i = column; i < values.length; i += 6) {
      const change = values[i] - (i < 3 ? 0 : values[i - 3]);
      pushNumber(bytes, change < 0 ? -2 * change - 1 : 2 * change);
    }
  return Uint8Array.from(bytes);
};

export const encodeTiles = edges =>
  groupByTile(edges).map(({ column, row, edges: members }) => ({
    column,
    row,
    count: members.length,
    bytes: encodeEdges(members),
  }));

const tileNumber = (column, row) => {
  let number = (4 ** ZOOM - 1) / 3;
  for (let size = TILES / 2; size >= 1; size /= 2) {
    const right = column & size ? 1 : 0;
    const low = row & size ? 1 : 0;
    number += size * size * ((3 * right) ^ low);
    if (low) continue;
    if (right) {
      column = size - 1 - column;
      row = size - 1 - row;
    }
    [column, row] = [row, column];
  }
  return number;
};

const encodeDirectory = entries => {
  const bytes = [];
  pushNumber(bytes, entries.length);
  entries.forEach(({ number }, i) =>
    pushNumber(bytes, i ? number - entries[i - 1].number : number),
  );
  entries.forEach(() => pushNumber(bytes, 1));
  entries.forEach(({ body }) => pushNumber(bytes, body.length));
  entries.forEach((_, i) => pushNumber(bytes, i ? 0 : 1));
  return gzipSync(Uint8Array.from(bytes), { level: 9 });
};

export const writeArchive = (file, tiles, metadata) => {
  const entries = tiles
    .map(({ column, row, bytes }) => ({
      number: tileNumber(column, row),
      body: gzipSync(bytes, { level: 9 }),
    }))
    .sort((a, b) => a.number - b.number);
  const directory = encodeDirectory(entries);
  const description = gzipSync(JSON.stringify(metadata));
  const bodies = entries.map(({ body }) => body);
  const bodyLength = bodies.reduce((sum, body) => sum + body.length, 0);
  const header = Buffer.alloc(HEADER_LENGTH);
  header.write('PMTiles', 0, 'latin1');
  header[7] = 3;
  const descriptionStart = HEADER_LENGTH + directory.length;
  const bodyStart = descriptionStart + description.length;
  [
    [HEADER_LENGTH, directory.length],
    [descriptionStart, description.length],
    [bodyStart, 0],
    [bodyStart, bodyLength],
    [entries.length, entries.length],
  ]
    .flat()
    .concat(entries.length)
    .forEach((value, i) => header.writeBigUInt64LE(BigInt(value), 8 + i * 8));
  header.set([1, 2, 2, 0, ZOOM, ZOOM], 96);
  writeFileSync(file, Buffer.concat([header, directory, description, ...bodies]));
  return HEADER_LENGTH + directory.length + description.length + bodyLength;
};
