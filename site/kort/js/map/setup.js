import { addProtocol } from '../../lib/maplibre-gl.mjs';
import { readTile } from './tile-archive.js';

export const registerPmtilesProtocol = () => {
  addProtocol('pmt', async (params, abortController) => {
    const [name, z, x, y] = params.url.slice(6).split('/');
    const url = `tiles/${name}.pmtiles?v=1`;
    return { data: await readTile(url, +z, +x, +y, abortController.signal) };
  });
};
