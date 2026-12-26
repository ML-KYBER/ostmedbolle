import { storage } from '../../../assets/js/core/storage.js';

/** A code the browser makes up for itself. It lets a visitor change a rating or move a vote. */
export const browserId = () => {
  let id = storage.read('bmo-enhed');
  if (typeof id !== 'string' || !/^[0-9a-f]{64}$/.test(id)) {
    id = [...crypto.getRandomValues(new Uint8Array(32))]
      .map(byte => byte.toString(16).padStart(2, '0'))
      .join('');
    storage.write('bmo-enhed', id);
  }
  return id;
};
