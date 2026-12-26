import { tabStorage } from '../assets/js/core/storage.js';

const TO_SEA = 'bmo-til-havet';
const FROM_SEA = 'bmo-fra-havet';

export const arrive = () => tabStorage.remove(TO_SEA);

export const backToTown = () => {
  tabStorage.set(FROM_SEA, '1');
  location.href = '/';
};
