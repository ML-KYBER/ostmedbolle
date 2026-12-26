import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { readTile } from '../../site/kort/js/map/tile-archive.js';
import { ROOT } from '../support/paths.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, begin, finish } = createSuite();

const TILES = path.join(ROOT, 'site/kort/tiles');
const HEADER = 127;
const LEAF = 0;
/** From the PMTiles specification, version 3. */
const NUMBERED = [
  [0, 0, 0, 0],
  [1, 0, 0, 1],
  [1, 0, 1, 2],
  [1, 1, 1, 3],
  [1, 1, 0, 4],
  [2, 0, 0, 5],
  [12, 3423, 1763, 19078479],
];

const varint = value => {
  const bytes = [];
  while (value >= 128) {
    bytes.push((value % 128) + 128);
    value = Math.floor(value / 128);
  }
  return [...bytes, value];
};

/** Entries are `{ id, run, length, offset }`, in the order of their numbers. */
const packDirectory = entries => {
  const steps = entries.map(({ id }, i) => id - (entries[i - 1]?.id ?? 0));
  const columns = [
    steps,
    entries.map(entry => entry.run),
    entries.map(entry => entry.length),
    entries.map(entry => entry.offset + 1),
  ];
  return gzipSync(Buffer.from([entries.length, ...columns.flat()].flatMap(varint)));
};

const packArchive = (root, leaves, tiles) => {
  const header = Buffer.alloc(HEADER);
  header.writeBigUInt64LE(BigInt(HEADER), 8);
  header.writeBigUInt64LE(BigInt(root.length), 16);
  header.writeBigUInt64LE(BigInt(HEADER + root.length), 40);
  header.writeBigUInt64LE(BigInt(HEADER + root.length + leaves.length), 56);
  return Buffer.concat([header, root, leaves, tiles]);
};

/** Tiles that hold their own number, put one after the other. */
const packTiles = ids => {
  const packed = ids.map(id => gzipSync(`tile ${id}`));
  const entries = [];
  let offset = 0;
  packed.forEach((bytes, i) => {
    entries.push({ id: ids[i], run: 1, length: bytes.length, offset });
    offset += bytes.length;
  });
  return { bytes: Buffer.concat(packed), entries };
};

const files = new Map();
let requests = [];
let failNext = 0;
let ignoresRanges = false;

globalThis.fetch = async (url, { headers, signal } = {}) => {
  requests.push(url);
  await new Promise(resolve => setTimeout(resolve, 5));
  signal?.throwIfAborted();
  if (failNext > 0) {
    failNext--;
    return new Response('', { status: 503 });
  }
  const [from, to] = headers.Range.match(/\d+/g).map(Number);
  const file = files.get(url);
  return ignoresRanges
    ? new Response(file)
    : new Response(file.subarray(from, to + 1), { status: 206 });
};

const textOf = async (...where) => new TextDecoder().decode(await readTile(...where));
/** The text of a tile, or what went wrong. */
const answer = (...where) => textOf(...where).catch(error => error.message);

const inRoot = packTiles(NUMBERED.map(([, , , id]) => id));
const flat = packArchive(packDirectory(inRoot.entries), Buffer.alloc(0), inRoot.bytes);

begin('one directory');
files.set('flat', flat);
for (const [z, x, y, id] of NUMBERED)
  check(`${z}/${x}/${y} is number ${id}`, (await textOf('flat', z, x, y)) === `tile ${id}`);
check('a tile the file does not have is empty', (await readTile('flat', 2, 3, 3)).length === 0);
check(
  'the directory is asked for once',
  requests.length === NUMBERED.length + 1,
  `${requests.length} requests`,
);

begin('equal tiles');
const sea = gzipSync('sea');
files.set(
  'run',
  packArchive(
    packDirectory([{ id: 1, run: 3, length: sea.length, offset: 0 }]),
    Buffer.alloc(0),
    sea,
  ),
);
check('the first of a run', (await textOf('run', 1, 0, 0)) === 'sea');
check('the last of a run', (await textOf('run', 1, 1, 1)) === 'sea');
check('the one after it is empty', (await textOf('run', 1, 1, 0)) === '');

begin('directories in a directory');
const leaves = [inRoot.entries.slice(0, 4), inRoot.entries.slice(4)].map(packDirectory);
const pointers = [
  { id: inRoot.entries[0].id, run: LEAF, length: leaves[0].length, offset: 0 },
  { id: inRoot.entries[4].id, run: LEAF, length: leaves[1].length, offset: leaves[0].length },
];
const deep = packArchive(packDirectory(pointers), Buffer.concat(leaves), inRoot.bytes);
files.set('deep', deep);
for (const [z, x, y, id] of NUMBERED)
  check(`${z}/${x}/${y} is number ${id}`, (await textOf('deep', z, x, y)) === `tile ${id}`);

files.set('shared', deep);
await readTile('shared', 1, 1, 0);
const left = new AbortController();
const both = Promise.all([answer('shared', 0, 0, 0, left.signal), answer('shared', 1, 0, 0)]);
left.abort(new Error('left the screen'));
const [gone, beside] = await both;
check('a tile that is not needed any more stops', gone === 'left the screen', gone);
check('the one beside it still comes', beside === 'tile 1', beside);

begin('a bad connection');
files.set('lost', deep);
failNext = 1;
check('the first try says so', (await answer('lost', 0, 0, 0)) === 'lost: 503');
check('the next one opens the file', (await answer('lost', 0, 0, 0)) === 'tile 0');
failNext = 1;
check('the same for a directory', (await answer('lost', 1, 1, 0)) === 'lost: 503');
check('which is asked for again', (await answer('lost', 1, 1, 0)) === 'tile 4');

begin('a server without byte ranges');
ignoresRanges = true;
files.set('whole', flat);
check('the tile is cut out of the whole file', (await textOf('whole', 1, 0, 1)) === 'tile 2');
ignoresRanges = false;

begin('the files of the map');
const LAYER_TAG = 0x1a;
const FIRST = {
  'verden.pmtiles': [0, 0, 0],
  'region.pmtiles': [6, 33, 19],
  'detalje.pmtiles': [11, 1095, 641],
};
const kept = readdirSync(TILES).filter(name => name.endsWith('.pmtiles'));
check('are the three maps and the shade', kept.length === 4, kept);
for (const [name, where] of Object.entries(FIRST)) {
  files.set(name, readFileSync(path.join(TILES, name)));
  requests = [];
  const bytes = await readTile(name, ...where);
  check(`${name} gives a vector tile`, bytes[0] === LAYER_TAG, bytes.length);
  check(`${name} in two requests`, requests.length === 2, requests.length);
}

finish();
