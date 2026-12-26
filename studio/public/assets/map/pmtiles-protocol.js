import { addProtocol } from './maplibre-gl.mjs';
import { readTile } from './tile-archive.js';

export function registerPmtilesProtocol() {
  addProtocol('pmt', async (params, abortController) => {
    const [name, z, x, y] = params.url.slice(6).split('/');
    const url = `/assets/map/tiles/${name}.pmtiles`;
    return { data: await readTile(url, +z, +x, +y, abortController.signal) };
  });
}
