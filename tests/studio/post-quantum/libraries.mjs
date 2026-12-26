import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../support/paths.mjs';
import { build, check } from './common.mjs';

export function checkImportMap() {
  const html = fs.readFileSync(path.join(build, 'public/index.html'), 'utf8');
  const map = JSON.parse(/<script type="importmap">([^<]+)<\/script>/.exec(html)?.[1] ?? '{}');
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'studio/vendor.lock.json'), 'utf8'));
  const scripts = Object.entries(lock.files).filter(([name]) => name.endsWith('.js'));
  const covered = scripts.filter(
    ([name, hash]) => map.integrity?.[`/assets/vendor/noble/${name}`] === hash,
  );
  check(
    'import map: every vendor file has the integrity vendor.mjs recorded',
    scripts.length > 0 && covered.length === scripts.length,
    `${covered.length} of ${scripts.length}`,
  );
  check(
    'import map: the noble engine module is covered',
    Boolean(map.integrity?.['/assets/js/keys/post-quantum-noble.js']),
  );
  check(
    'vendor.lock.json: the four pinned packages',
    Object.keys(lock.packages).sort().join() ===
      '@noble/ciphers,@noble/curves,@noble/hashes,@noble/post-quantum',
  );
}

const VENDOR = path.join(ROOT, 'studio/public/assets/vendor/noble');

/** The copy of the noble libraries in the repository is the one that vendor.mjs recorded. */
export function checkVendorCopy() {
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'studio/vendor.lock.json'), 'utf8'));
  const present = fs
    .readdirSync(VENDOR, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && !entry.name.startsWith('._'))
    .map(entry => path.relative(VENDOR, path.join(entry.parentPath, entry.name)));
  const changed = Object.entries(lock.files).filter(([name, recorded]) => {
    const bytes = fs.readFileSync(path.join(VENDOR, name));
    return `sha384-${crypto.createHash('sha384').update(bytes).digest('base64')}` !== recorded;
  });
  check(
    'vendor: the copy in the repository is byte for byte the recorded one',
    changed.length === 0 && present.sort().join() === Object.keys(lock.files).sort().join(),
    changed.map(([name]) => name).join(' '),
  );
  const tool = fs.readFileSync(path.join(ROOT, 'studio/vendor.mjs'), 'utf8');
  check(
    'vendor: the recorded versions and integrities are the ones vendor.mjs pins',
    Object.entries(lock.packages).every(
      ([name, pinned]) =>
        tool.includes(`'${name}': '${pinned.version}'`) && tool.includes(pinned.integrity),
    ),
  );
}
