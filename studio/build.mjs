import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { withoutComments } from '../tools/release/comments.mjs';
import { creditOf, withCredit } from '../tools/release/credit.mjs';
import { copyFolder, filesIn, rewrite } from '../tools/release/files.mjs';

const STUDIO = import.meta.dirname;
const BY_OTHERS = /^assets\/(vendor\/|map\/maplibre-gl)/;
const TAG = /<(?:link rel="stylesheet" href|script (?:type="module" )?src)="(\/assets\/[^"]+)"/g;

const digest = (algorithm, data) =>
  `${algorithm}-${createHash(algorithm).update(data).digest('base64')}`;

const fill = (text, place, value) => {
  if (!text.includes(place)) throw new Error(`Nowhere to put ${place}`);
  return text.replaceAll(place, () => value);
};

const checkPhp = (folder, files) => {
  const scripts = files.filter(file => file.endsWith('.php'));
  execFileSync('php', ['-l', ...scripts], { cwd: folder, stdio: ['ignore', 'ignore', 'inherit'] });
};

/** Every script and stylesheet gets its hash in the page, the ones that are imported in an import map. */
const addIntegrity = folder => {
  const hashes = Object.fromEntries(
    filesIn(folder)
      .filter(file => /^assets\/.+\.(js|mjs|css)$/.test(file))
      .map(file => [`/${file}`, digest('sha384', readFileSync(path.join(folder, file)))]),
  );
  const scripts = Object.entries(hashes).filter(([file]) => !file.endsWith('.css'));
  const map = JSON.stringify({ integrity: Object.fromEntries(scripts) });
  rewrite(path.join(folder, 'index.html'), html =>
    fill(html, 'IMPORTMAP_JSON', map).replace(TAG, (tag, file) => {
      if (!hashes[file]) throw new Error(`index.html points to ${file}, which does not exist`);
      return `${tag} integrity="${hashes[file]}"`;
    }),
  );
  rewrite(path.join(folder, '.htaccess'), text =>
    fill(text, 'IMPORTMAP_HASH', digest('sha256', map).replace('sha256-', '')),
  );
};

/** Makes the two folders that go to the server, `public` and `app`, and says which files are in them. */
export const buildStudio = out => {
  const pages = path.join(out, 'public');
  const app = path.join(out, 'app');
  copyFolder(path.join(STUDIO, 'public'), pages);
  copyFolder(path.join(STUDIO, 'app'), app);
  copyFileSync(path.join(STUDIO, 'studio_admin.php'), path.join(app, 'studio_admin.php'));
  checkPhp(out, filesIn(out));

  const boxes = creditOf(readFileSync(path.join(pages, 'index.html'), 'utf8'));
  for (const file of filesIn(pages)) {
    const type = path.extname(file);
    if (!boxes[type] || BY_OTHERS.test(file)) continue;
    rewrite(path.join(pages, file), text => withCredit(withoutComments[type](text), boxes[type]));
  }
  addIntegrity(pages);
  return filesIn(out);
};

if (import.meta.main) {
  const { values } = parseArgs({ options: { out: { type: 'string', default: 'dist' } } });
  const out = path.resolve(STUDIO, path.basename(values.out));
  // The folder is emptied first, so it can only be one of these.
  if (!/^dist(-[a-z0-9]+)?$/i.test(path.basename(out)))
    throw new Error('--out is dist or dist-<name>');
  rmSync(out, { recursive: true, force: true });
  console.log(`${buildStudio(out).length} files in ${path.relative(process.cwd(), out)}`);
}
