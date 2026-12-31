import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { TARGET, vendored } from '../../tools/vendor/three.mjs';
import { ROOT, SITE } from '../support/paths.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();

const read = file => readFileSync(path.join(ROOT, file), 'utf8');
const expected = vendored();
const shipped = readdirSync(TARGET).filter(name => !name.startsWith('.'));

check(
  'the folder holds what the script makes, no more and no less',
  shipped.sort().join() === [...expected.keys()].sort().join(),
  shipped,
);
for (const [name, content] of expected) {
  const same = shipped.includes(name) && readFileSync(path.join(TARGET, name), 'utf8') === content;
  check(`${name} is as the package has it (npm run vendor:three)`, same);
}

const release = `r${JSON.parse(read('node_modules/three/package.json')).version.split('.')[1]}`;
const row = read('THIRD-PARTY.md')
  .split('\n')
  .find(line => line.includes('[three.js]'));
check(`THIRD-PARTY.md names ${release}`, row?.split('|')[2].trim() === release, row);

const list = read(path.relative(ROOT, path.join(SITE, 'index.html'))).match(
  /for \(const f of \[([^\]]+)\]\) \{[^}]*'\/assets\/three\/' \+ f/,
);
const preloaded = list?.[1].match(/[^'\s,]+/g) ?? [];
check('the start page has a preload list', preloaded.length > 0);
for (const name of preloaded) check(`the preloaded ${name} exists`, shipped.includes(name));

finish();
