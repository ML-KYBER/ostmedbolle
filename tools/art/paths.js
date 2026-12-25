import path from 'node:path';

export const ROOT = path.join(import.meta.dirname, '../..');
export const SITE = path.join(ROOT, 'site');
export const ASSETS = path.join(SITE, 'assets');
export const STREET_SPRITE = path.join(ASSETS, 'gade.svg');

export const outputTo = (fallback, given = process.argv[2]) =>
  given ? path.resolve(given) : fallback;
