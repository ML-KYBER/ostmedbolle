import { addProtocol } from './maplibre-gl.mjs';

const TILES = '/assets/map/tiles';
const archives = {};
let registered = false;

async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function fetchRange(url, offset, length, signal) {
  const response = await fetch(url, {
    headers: { Range: `bytes=${offset}-${offset + length - 1}` },
    signal,
  });
  if (response.status !== 206 && response.status !== 200) {
    throw new Error(`${url}: ${response.status}`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  return response.status === 200 && bytes.length > length
    ? bytes.subarray(offset, offset + length)
    : bytes;
}

function parseDirectory(bytes) {
  let position = 0;
  const readVarint = () => {
    let value = 0;
    let factor = 1;
    let byte;
    do {
      byte = bytes[position++];
      value += (byte & 0x7f) * factor;
      factor *= 128;
    } while (byte >= 0x80);
    return value;
  };
  const count = readVarint();
  const tileIds = [];
  const runLengths = [];
  const lengths = [];
  const offsets = [];
  let tileId = 0;
  for (let i = 0; i < count; i++) {
    tileId += readVarint();
    tileIds.push(tileId);
  }
  for (let i = 0; i < count; i++) runLengths.push(readVarint());
  for (let i = 0; i < count; i++) lengths.push(readVarint());
  for (let i = 0; i < count; i++) {
    const value = readVarint();
    offsets.push(value === 0 && i > 0 ? offsets[i - 1] + lengths[i - 1] : value - 1);
  }
  return { tileIds, runLengths, lengths, offsets };
}

function openArchive(name) {
  archives[name] ??= (async () => {
    const url = `${TILES}/${name}.pmtiles`;
    const header = await fetchRange(url, 0, 16384);
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
    const readNumber = at => Number(view.getBigUint64(at, true));
    const rootOffset = readNumber(8);
    const rootLength = readNumber(16);
    return {
      url,
      leafDirectoryOffset: readNumber(40),
      tileDataOffset: readNumber(56),
      rootDirectory: parseDirectory(
        await gunzip(header.subarray(rootOffset, rootOffset + rootLength)),
      ),
      leafDirectories: new Map(),
    };
  })();
  return archives[name];
}

function toTileId(z, x, y) {
  let id = (4 ** z - 1) / 3;
  for (let level = z - 1; level >= 0; level--) {
    const size = 2 ** level;
    const quadrantX = x & size ? 1 : 0;
    const quadrantY = y & size ? 1 : 0;
    id += size * size * ((3 * quadrantX) ^ quadrantY);
    if (quadrantY === 0) {
      if (quadrantX === 1) {
        x = size - 1 - x;
        y = size - 1 - y;
      }
      [x, y] = [y, x];
    }
  }
  return id;
}

async function findTile(archive, tileId, signal) {
  let directory = archive.rootDirectory;
  for (let depth = 0; depth < 4; depth++) {
    let low = 0;
    let high = directory.tileIds.length - 1;
    if (high < 0 || tileId < directory.tileIds[0]) return null;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (directory.tileIds[middle] <= tileId) low = middle;
      else high = middle - 1;
    }
    if (directory.runLengths[low] === 0) {
      const offset = directory.offsets[low];
      if (!archive.leafDirectories.has(offset)) {
        const leaf = fetchRange(
          archive.url,
          archive.leafDirectoryOffset + offset,
          directory.lengths[low],
          signal,
        )
          .then(gunzip)
          .then(parseDirectory);
        archive.leafDirectories.set(offset, leaf);
      }
      directory = await archive.leafDirectories.get(offset);
      continue;
    }
    return tileId < directory.tileIds[low] + directory.runLengths[low]
      ? { offset: archive.tileDataOffset + directory.offsets[low], length: directory.lengths[low] }
      : null;
  }
  return null;
}

export function registerPmtilesProtocol() {
  if (registered) return;
  registered = true;
  addProtocol('pmt', async (params, abortController) => {
    const [name, z, x, y] = params.url.slice(6).split('/');
    const archive = await openArchive(name);
    const tile = await findTile(archive, toTileId(+z, +x, +y), abortController.signal);
    if (!tile) return { data: new Uint8Array(0) };
    const packed = await fetchRange(archive.url, tile.offset, tile.length, abortController.signal);
    return { data: await gunzip(packed) };
  });
}
