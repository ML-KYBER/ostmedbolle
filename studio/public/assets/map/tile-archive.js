// The public map and Studio's map carry the same copy of this file.
const archives = new Map();

/** Asks once for everyone who waits, and forgets a request that failed so the next one tries again. */
const once = (kept, key, load) => {
  if (!kept.has(key))
    kept.set(
      key,
      load().catch(error => {
        kept.delete(key);
        throw error;
      }),
    );
  return kept.get(key);
};

const gunzip = async bytes =>
  new Uint8Array(
    await new Response(
      new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer(),
  );

const fetchRange = async (url, offset, length, signal) => {
  const response = await fetch(url, {
    headers: { Range: `bytes=${offset}-${offset + length - 1}` },
    signal,
  });
  if (response.status !== 206 && response.status !== 200)
    throw new Error(`${url}: ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  return response.status === 200 && bytes.length > length
    ? bytes.subarray(offset, offset + length)
    : bytes;
};

const parseDirectory = bytes => {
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
};

const openArchive = url =>
  once(archives, url, async () => {
    const header = await fetchRange(url, 0, 16384);
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
    const readNumber = byteOffset => Number(view.getBigUint64(byteOffset, true));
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
  });

/** Takes no signal: several tiles wait for the same directory, and one of them may give up. */
const openLeaf = (archive, offset, length) =>
  once(archive.leafDirectories, offset, async () =>
    parseDirectory(
      await gunzip(await fetchRange(archive.url, archive.leafDirectoryOffset + offset, length)),
    ),
  );

/** Tiles are numbered level by level along a Hilbert curve. */
const toTileId = (z, x, y) => {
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
};

const findTile = async (archive, tileId) => {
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
      directory = await openLeaf(archive, directory.offsets[low], directory.lengths[low]);
      continue;
    }
    return tileId < directory.tileIds[low] + directory.runLengths[low]
      ? { offset: archive.tileDataOffset + directory.offsets[low], length: directory.lengths[low] }
      : null;
  }
  return null;
};

/** One tile out of a PMTiles file, or no bytes when the file does not have it. */
export const readTile = async (url, z, x, y, signal) => {
  const archive = await openArchive(url);
  const tile = await findTile(archive, toTileId(z, x, y));
  return tile ? gunzip(await fetchRange(url, tile.offset, tile.length, signal)) : new Uint8Array(0);
};
