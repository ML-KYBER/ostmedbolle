import { chmodSync, constants, cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '../..');

// A Mac leaves files of its own on every drive it writes to.
const ofTheMac = name => name.startsWith('._') || name === '.DS_Store';

/** The files in a folder and everything below it, as paths from that folder. */
export const filesIn = folder =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && !ofTheMac(entry.name))
    .map(entry => path.relative(folder, path.join(entry.parentPath, entry.name)))
    .sort();

/** Copies a folder with the rights a web server needs: all may read, only we may write. */
export const copyFolder = (from, to) => {
  const filter = source => !ofTheMac(path.basename(source));
  cpSync(from, to, { recursive: true, filter, mode: constants.COPYFILE_FICLONE });
  chmodSync(to, 0o755);
  for (const entry of readdirSync(to, { recursive: true, withFileTypes: true }))
    chmodSync(path.join(entry.parentPath, entry.name), entry.isDirectory() ? 0o755 : 0o644);
};

export const rewrite = (file, change) => {
  const text = readFileSync(file, 'utf8');
  const changed = change(text);
  if (changed !== text) writeFileSync(file, changed);
};
