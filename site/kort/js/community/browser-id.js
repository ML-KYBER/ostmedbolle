import { pageStorage, storage } from '../../../assets/js/core/storage.js';

/** A code the browser makes up for itself. It lets a visitor change a rating or move a vote. */
export const browserId = () => {
  let id = pageStorage.read('bmo-enhed');
  if (typeof id !== 'string' || !/^[0-9a-f]{64}$/.test(id)) {
    id = [...crypto.getRandomValues(new Uint8Array(32))]
      .map(byte => byte.toString(16).padStart(2, '0'))
      .join('');
    pageStorage.write('bmo-enhed', id);
  }
  return id;
};

/** False when the browser saves nothing: a rating or a vote can then only be changed on this page. */
export const isIdKept = () => storage.read('bmo-enhed') === browserId();
