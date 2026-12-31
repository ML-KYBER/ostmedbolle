import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'acorn';

const ROOT = path.resolve(import.meta.dirname, '../..');
const PACKAGE = path.join(ROOT, 'node_modules/three');
export const TARGET = path.join(ROOT, 'site/assets/three');
const LOADER = 'examples/jsm/loaders/GLTFLoader.js';
// Not every release has a minified build.
const buildIn = folder =>
  ['build/three.module.min.js', 'build/three.module.js'].find(file =>
    existsSync(path.join(folder, file)),
  );

const specifiers = code =>
  parse(code, { ecmaVersion: 'latest', sourceType: 'module' })
    .body.map(node => node.source)
    .filter(Boolean);

const resolve = (from, specifier, build) => {
  if (specifier === 'three') return build;
  if (specifier.startsWith('.')) return path.posix.join(path.posix.dirname(from), specifier);
  throw new Error(`${from} imports ${specifier}, which has no file here`);
};

/** The files of the folder, by name, as they come out of the package in `folder`. */
export const vendored = (folder = PACKAGE) => {
  const files = new Map([['LICENSE', readFileSync(path.join(folder, 'LICENSE'), 'utf8')]]);
  const build = buildIn(folder);
  const waiting = [build, LOADER];
  const seen = new Map();
  while (waiting.length) {
    const file = waiting.pop();
    const name = path.posix.basename(file);
    if (seen.get(name) === file) continue;
    if (seen.has(name)) throw new Error(`Two files are called ${name}`);
    seen.set(name, file);
    let code = readFileSync(path.join(folder, file), 'utf8');
    // Backwards, so the positions of the earlier ones still hold.
    for (const { value, raw, start, end } of specifiers(code).reverse()) {
      const needed = resolve(file, value, build);
      waiting.push(needed);
      const address = `${raw[0]}./${path.posix.basename(needed)}${raw[0]}`;
      code = code.slice(0, start) + address + code.slice(end);
    }
    files.set(name, code);
  }
  return files;
};

export const write = (files, target = TARGET) => {
  for (const name of readdirSync(target)) {
    if (name.endsWith('.js') && !files.has(name)) rmSync(path.join(target, name));
  }
  for (const [name, content] of files) writeFileSync(path.join(target, name), content);
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = vendored();
  write(files);
  console.log(`site/assets/three: ${[...files.keys()].sort().join(', ')}`);
}
