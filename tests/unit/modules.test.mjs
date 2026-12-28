import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { readModules } from '../support/modules.mjs';
import { ROOT } from '../support/paths.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, begin, finish } = createSuite();

const RULES = [
  'site/assets/js/games/sim/*.js',
  'site/assets/js/heist/chase.js',
  'site/bag/bake/{rules,compare}.js',
  'site/boersen/market.js',
  'site/bydel/standings.js',
  'site/havet/game/{daily,economy,sixes}.js',
  'site/horoskop/horoskop-logic.js',
  'site/indeks/{hedonic,stats}.js',
  'site/kort/js/*/*-logic.js',
  'site/kort/js/route/{route-plan,walk-geometry,walk-search}.js',
  'site/taarnet/ride/ride-{course,physics}.js',
];
const SCREEN = ['document', 'window', 'requestAnimationFrame', 'getComputedStyle', 'matchMedia'];
const STARTS_LIGHT = [
  'site/assets/js/main.js',
  'site/bag/bag.js',
  'site/galaksen/galaksen.js',
  'site/havet/havet.js',
  'site/kort/kort.js',
];
const THREE = /\/three\//;

const modules = readModules();
const texts = [
  ...globSync('{site,studio}/**/*.{html,php}', { cwd: ROOT, exclude: ['**/dist*/**'] }).map(
    file => [file, readFileSync(path.join(ROOT, file), 'utf8')],
  ),
  ...[...modules.values()].map(({ file, text }) => [file, text]),
];

/** A module and everything that comes with it from the start. */
const startOf = (file, seen = new Set()) => {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const { to } of modules.get(file)?.imports ?? []) if (to) startOf(to, seen);
  return seen;
};

const circles = () => {
  const found = [];
  const done = new Set();
  const follow = (file, way) => {
    if (way.includes(file)) found.push([...way.slice(way.indexOf(file)), file].join(' > '));
    if (done.has(file)) return;
    done.add(file);
    for (const { to } of modules.get(file)?.imports ?? []) follow(to, [...way, file]);
  };
  for (const file of modules.keys()) follow(file, []);
  return found;
};

/** What a module exports itself and what it passes on from others. */
const offeredBy = file => {
  const { imports, exports } = modules.get(file);
  return [...exports, ...imports.flatMap(({ to, all }) => (all ? offeredBy(to) : []))];
};

begin('imports');
for (const { file, imports } of modules.values()) {
  const missing = imports.flatMap(({ to, address, names }) => {
    if (!to) return [];
    if (!existsSync(path.join(ROOT, to))) return address;
    return modules.has(to)
      ? names.filter(name => name !== '*' && !offeredBy(to).includes(name))
      : [];
  });
  check(`${file} imports what is there`, !missing.length, missing.join(', '));
}

/** The names behind an import: the parts of a whole module, or the fields of an object. */
const partsOf = (file, name) => {
  if (name === '*') return offeredBy(file);
  const { objects, imports } = modules.get(file);
  const from = imports.find(({ to, all }) => all && offeredBy(to).includes(name));
  return objects.get(name) ?? (from ? partsOf(from.to, name) : null);
};

for (const { file, imports, reads } of modules.values()) {
  const missing = imports.flatMap(({ to, names, locals = [] }) =>
    locals.flatMap((local, i) => {
      const parts = modules.has(to) ? partsOf(to, names[i]) : null;
      if (!parts) return [];
      return reads
        .filter(([object, field]) => object === local && !parts.includes(field) && !(field in {}))
        .map(([object, field]) => `${object}.${field}`);
    }),
  );
  if (reads.length)
    check(`${file} reads what is there`, !missing.length, [...new Set(missing)].join(', '));
}
check('no two modules wait for each other', !circles().length, circles().join('\n'));

begin('exports');
const wanted = new Map([...modules.keys()].map(file => [file, new Set()]));

const matching = address => {
  const pattern = new RegExp(`^${RegExp.escape(address).replaceAll('\\*', '.+')}$`);
  return [...modules.keys()].filter(file => pattern.test(file));
};

for (const { imports, later } of modules.values()) {
  for (const { to, names } of imports) names.forEach(name => wanted.get(to)?.add(name));
  for (const { to } of later)
    if (to?.includes('*')) matching(to).forEach(file => wanted.get(file).add('*'));
}

/** The texts that name a file: pages, endpoints, and modules that work out its address. */
const namedIn = file => {
  const name = path.basename(file);
  return texts.filter(([from, text]) => from !== file && text.includes(name));
};

for (const { file, exports } of modules.values()) {
  const names = wanted.get(file);
  if (names.has('*') || file.endsWith('.config.js')) continue;
  const spare = exports.filter(name => !names.has(name));
  if (names.size && !spare.length) continue;
  const others = namedIn(file);
  const unused = spare.filter(name => !others.some(([, text]) => text.includes(name)));
  check(`${file} exports what others use`, !unused.length, unused.join(', '));
  if (/^(site|studio\/public)\//.test(file) && !names.size)
    check(`${file} is asked for`, others.length > 0);
}

begin('rules');
for (const rule of RULES) check(`${rule} is there`, globSync(rule, { cwd: ROOT }).length > 0);
for (const file of globSync(RULES, { cwd: ROOT }).sort()) {
  const parts = [...startOf(file)];
  const touched = SCREEN.filter(name => parts.some(part => modules.get(part)?.names.has(name)));
  check(
    `${file} knows no screen`,
    !touched.length && !parts.some(part => THREE.test(part)),
    touched,
  );
}

begin('three.js comes later');
// The front page fetches each of its parts for itself, and they all belong to its start.
const TOWN = modules.get('site/assets/js/main.js').later.map(({ to }) => to);
check('the front page has parts', TOWN.length > 20);
for (const file of new Set([...STARTS_LIGHT, ...TOWN]))
  check(file, modules.has(file) && ![...startOf(file)].some(part => THREE.test(part)));

finish();
