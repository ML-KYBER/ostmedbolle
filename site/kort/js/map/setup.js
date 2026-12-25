import { addProtocol, setTrustedTypesPolicy } from '../../lib/maplibre-gl.mjs';

const WORKER_PATHS = ['/kort/lib/maplibre-gl-worker.mjs', '/kort/js/route/route-worker.js'];
const archives = {};
let policy = null;

export const installTrustedTypesPolicy = () => {
  if (!window.trustedTypes) return;
  policy = trustedTypes.createPolicy('kort', {
    createScriptURL: url => {
      const parsed = new URL(url, location.href);
      if (parsed.origin === location.origin && WORKER_PATHS.includes(parsed.pathname))
        return parsed.href;
      throw new TypeError('Blokeret script: ' + url);
    },
    createHTML: () => {
      throw new TypeError('HTML er slået fra');
    },
  });
  setTrustedTypesPolicy(policy);
};

export const trustedWorkerUrl = url => (policy ? policy.createScriptURL(url) : url);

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
    let value = 0,
      factor = 1,
      byte;
    do {
      byte = bytes[position++];
      value += (byte & 0x7f) * factor;
      factor *= 128;
    } while (byte >= 0x80);
    return value;
  };
  const count = readVarint(),
    tileIds = [],
    runLengths = [],
    lengths = [],
    offsets = [];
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

const openArchive = name =>
  (archives[name] ??= (async () => {
    const url = `tiles/${name}.pmtiles?v=1`;
    const header = await fetchRange(url, 0, 16384);
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
    const readNumber = byteOffset => Number(view.getBigUint64(byteOffset, true));
    const rootOffset = readNumber(8),
      rootLength = readNumber(16);
    return {
      url,
      leafDirectoryOffset: readNumber(40),
      tileDataOffset: readNumber(56),
      rootDirectory: parseDirectory(
        await gunzip(header.subarray(rootOffset, rootOffset + rootLength)),
      ),
      leafDirectories: new Map(),
    };
  })().catch(error => {
    delete archives[name];
    throw error;
  }));

const toTileId = (z, x, y) => {
  let id = (4 ** z - 1) / 3;
  for (let level = z - 1; level >= 0; level--) {
    const size = 2 ** level,
      quadrantX = x & size ? 1 : 0,
      quadrantY = y & size ? 1 : 0;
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

const findTile = async (archive, tileId, signal) => {
  let directory = archive.rootDirectory;
  for (let depth = 0; depth < 4; depth++) {
    let low = 0,
      high = directory.tileIds.length - 1;
    if (high < 0 || tileId < directory.tileIds[0]) return null;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (directory.tileIds[middle] <= tileId) low = middle;
      else high = middle - 1;
    }
    if (directory.runLengths[low] === 0) {
      const offset = directory.offsets[low];
      if (!archive.leafDirectories.has(offset))
        archive.leafDirectories.set(
          offset,
          fetchRange(
            archive.url,
            archive.leafDirectoryOffset + offset,
            directory.lengths[low],
            signal,
          )
            .then(gunzip)
            .then(parseDirectory),
        );
      directory = await archive.leafDirectories.get(offset);
      continue;
    }
    return tileId < directory.tileIds[low] + directory.runLengths[low]
      ? { offset: archive.tileDataOffset + directory.offsets[low], length: directory.lengths[low] }
      : null;
  }
  return null;
};

export const readTile = async (name, z, x, y, signal) => {
  const archive = await openArchive(name),
    tile = await findTile(archive, toTileId(z, x, y), signal);
  return tile
    ? gunzip(await fetchRange(archive.url, tile.offset, tile.length, signal))
    : new Uint8Array(0);
};

export const registerPmtilesProtocol = () => {
  addProtocol('pmt', async (params, abortController) => {
    const [name, z, x, y] = params.url.slice(6).split('/');
    return { data: await readTile(name, +z, +x, +y, abortController.signal) };
  });
};
