import { addProtocol } from '../../lib/maplibre-gl.mjs';
import { readTile } from './tile-archive.js';

export const registerPmtilesProtocol = () => {
  addProtocol('pmt', async (params, abortController) => {
    const [name, z, x, y] = params.url.slice(6).split('/');
    return { data: await readTile(name, +z, +x, +y, abortController.signal) };
  });
};
