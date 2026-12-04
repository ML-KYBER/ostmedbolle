import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGES = {
  '@noble/post-quantum': '0.7.1',
  '@noble/curves': '2.4.0',
  '@noble/hashes': '2.4.0',
  '@noble/ciphers': '2.4.0',
};
const EXPECTED = {
  '@noble/post-quantum':
    'sha512-+P9981IiAnVh+rmcubozzVwrEy3XsN/tMhTnvsjV9VDaYpOnNCqWqKo2FLWxbu92YHfjGIlE5XnW175UK+ln+Q==',
  '@noble/curves':
    'sha512-P4/62zrgfH33CneE3Dn4WhJVA22YUU0eR51wKIan4NVRvwsA0YnPTwWGpNbpuacSujmSFLvyzpyuR30+fbq2Ew==',
  '@noble/hashes':
    'sha512-X5XaVWZIBCT7HHZGm5I7ZQXDwLG+bGXuSrMQAW+7Zvl87h1kmc1ZB1VSRJcpUfoUrGQp4Fkoxm5kZ+Ms+aW+eA==',
  '@noble/ciphers':
    'sha512-AnjFn0Jv92laAkvMrghlFZq4qQCIN/4DxFV/eooqtC2YTjB7kBeLMS2T9KJX4Dn+ZVXLOwK0lSgqDtx9gvxtiw==',
};
const ENTRIES = ['@noble/post-quantum/ml-kem.js', '@noble/post-quantum/ml-dsa.js'];
const LICENCES = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE'];

const studioDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.dirname(studioDir);
const workDir = path.join(projectDir, '.tmp', 'studio-vendor');
const modulesDir = path.join(workDir, 'node_modules');
const targetDir = path.join(studioDir, 'public', 'assets', 'vendor', 'noble');
const lockFile = path.join(studioDir, 'vendor.lock.json');

function stop(text) {
  console.error(`vendor: ${text}`);
  process.exit(1);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function installedVersion(name) {
  const file = path.join(modulesDir, name, 'package.json');
  return fs.existsSync(file) ? readJson(file).version : null;
}

function installed() {
  if (!fs.existsSync(path.join(workDir, 'package-lock.json'))) return false;
  return Object.entries(PACKAGES).every(([name, version]) => installedVersion(name) === version);
}

function install() {
  fs.mkdirSync(workDir, { recursive: true });
  const manifest = { name: 'studio-vendor', private: true, dependencies: PACKAGES };
  fs.writeFileSync(path.join(workDir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  execFileSync(
    'npm',
    [
      'install',
      '--ignore-scripts',
      '--save-exact',
      '--no-audit',
      '--no-fund',
      '--no-update-notifier',
    ],
    { cwd: workDir, stdio: 'inherit' },
  );
}

function lockedPackages() {
  const lock = readJson(path.join(workDir, 'package-lock.json'));
  const found = {};
  for (const [where, entry] of Object.entries(lock.packages ?? {})) {
    if (where === '') continue;
    const name = where.replace(/^node_modules\//, '');
    if (!Object.hasOwn(PACKAGES, name)) stop(`unexpected package in the lockfile: ${where}`);
    found[name] = { version: entry.version, resolved: entry.resolved, integrity: entry.integrity };
  }
  for (const [name, version] of Object.entries(PACKAGES)) {
    if (found[name]?.version !== version) stop(`${name} is not ${version} in the lockfile`);
    if (!/^sha512-[A-Za-z0-9+/]+={0,2}$/.test(found[name].integrity ?? '')) {
      stop(`${name} has no sha512 integrity in the lockfile`);
    }
    if (found[name].integrity !== EXPECTED[name]) {
      stop(`${name} integrity differs from the pinned value`);
    }
    if (installedVersion(name) !== version) stop(`${name} ${version} is not installed`);
  }
  return Object.fromEntries(Object.keys(PACKAGES).map(name => [name, found[name]]));
}

function packageOf(file) {
  const relative = path.relative(modulesDir, file).split(path.sep);
  if (relative[0] !== '@noble' || relative.length < 3 || relative.includes('node_modules')) {
    stop(`file outside the pinned packages: ${file}`);
  }
  return { name: `${relative[0]}/${relative[1]}`, inner: relative.slice(2).join('/') };
}

function exportTarget(value) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') return exportTarget(value.import ?? value.default);
  return null;
}

function resolveBare(specifier) {
  const match = /^(@noble\/[a-z-]+)(?:\/(.+))?$/.exec(specifier);
  if (!match || !Object.hasOwn(PACKAGES, match[1])) stop(`import outside the pin: ${specifier}`);
  const base = path.join(modulesDir, match[1]);
  const meta = readJson(path.join(base, 'package.json'));
  const key = match[2] ? `./${match[2]}` : '.';
  const target = meta.exports ? exportTarget(meta.exports[key]) : key;
  if (!target) stop(`${specifier} is not exported`);
  return path.join(base, target);
}

function importsOf(source) {
  const found = new Set();
  const patterns = [
    /\b(?:import|export)\s[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) found.add(match[1]);
  }
  return [...found];
}

function resolve(specifier, from) {
  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    return path.resolve(path.dirname(from), specifier);
  }
  return resolveBare(specifier);
}

function walk() {
  const reached = new Map();
  const queue = ENTRIES.map(entry => resolveBare(entry));
  while (queue.length) {
    const file = queue.shift();
    if (reached.has(file)) continue;
    if (!file.endsWith('.js') || !fs.existsSync(file)) stop(`missing module: ${file}`);
    const source = fs.readFileSync(file, 'utf8');
    const links = new Map();
    for (const specifier of importsOf(source)) {
      const target = resolve(specifier, file);
      links.set(specifier, target);
      queue.push(target);
    }
    reached.set(file, { source, links });
  }
  return reached;
}

function destination(file) {
  const { name, inner } = packageOf(file);
  return path.join(targetDir, name.slice('@noble/'.length), inner);
}

function relativeSpecifier(from, to) {
  const text = path.relative(path.dirname(from), to).split(path.sep).join('/');
  return text.startsWith('.') ? text : `./${text}`;
}

function rewrite(file, { source, links }) {
  const out = destination(file);
  let text = source;
  for (const [specifier, target] of links) {
    if (specifier.startsWith('.')) continue;
    const local = relativeSpecifier(out, destination(target));
    text = text
      .replaceAll(`'${specifier}'`, `'${local}'`)
      .replaceAll(`"${specifier}"`, `"${local}"`);
  }
  text = text.replace(/\n\/\/# sourceMappingURL=\S+\s*$/, '\n');
  for (const specifier of importsOf(text)) {
    if (!specifier.startsWith('.')) stop(`bare import left in ${file}: ${specifier}`);
  }
  return { out, text };
}

function sri(data) {
  return `sha384-${createHash('sha384').update(data).digest('base64')}`;
}

function licence(name) {
  const base = path.join(modulesDir, name);
  const file = LICENCES.map(item => path.join(base, item)).find(item => fs.existsSync(item));
  if (!file) stop(`${name} has no licence file`);
  return file;
}

function plan(file, data, written, outputs) {
  const relative = path.relative(targetDir, file).split(path.sep).join('/');
  written[relative] = sri(data);
  outputs.push([file, data]);
}

function removeStale(written) {
  if (!fs.existsSync(lockFile)) return;
  const before = Object.keys(readJson(lockFile).files ?? {});
  for (const relative of before) {
    if (written[relative] || relative.includes('..')) continue;
    const file = path.join(targetDir, relative);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
}

if (!installed()) install();
const packages = lockedPackages();
const reached = walk();
const written = {};
const outputs = [];
const used = new Set();
for (const [file, entry] of reached) {
  const { out, text } = rewrite(file, entry);
  plan(out, text, written, outputs);
  used.add(packageOf(file).name);
}
for (const name of [...used].sort()) {
  plan(
    path.join(targetDir, name.slice('@noble/'.length), 'LICENSE'),
    fs.readFileSync(licence(name)),
    written,
    outputs,
  );
}
const files = Object.fromEntries(Object.entries(written).sort(([a], [b]) => (a < b ? -1 : 1)));
const lockText = `${JSON.stringify({ packages, files }, null, 2)}\n`;
if (fs.existsSync(lockFile) && fs.readFileSync(lockFile, 'utf8') !== lockText) {
  stop(
    'the new lock differs from vendor.lock.json; nothing written. Remove the lock on purpose to accept new files',
  );
}
for (const [file, data] of outputs) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}
removeStale(written);
fs.writeFileSync(lockFile, lockText);
console.log(`vendor: ${Object.keys(files).length} files from ${[...used].sort().join(', ')}`);
