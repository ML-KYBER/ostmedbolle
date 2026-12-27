import fs from 'node:fs';
import path from 'node:path';
import { animals } from '../../site/havet/sound/animals.js';
import { beast } from '../../site/havet/sound/beast.js';
import { boats } from '../../site/havet/sound/boats.js';
import { land } from '../../site/havet/sound/land.js';
import { TRIMS } from '../../site/havet/sound/levels.js';
import { createSuite } from '../support/suite.mjs';

const SEA = new URL('../../site/havet/', import.meta.url).pathname;
const CALL = /\b(?:play|sound)\(([^,)]*'[^,)]*)/g;

const { check, finish } = createSuite();
const made = { ...boats, ...animals, ...beast, ...land };

const files = fs
  .readdirSync(SEA, { recursive: true })
  .filter(file => file.endsWith('.js') && !file.startsWith('sound/'));
const asked = new Map();
for (const file of files)
  for (const [, first] of fs.readFileSync(path.join(SEA, file), 'utf8').matchAll(CALL))
    for (const [, name] of first.replace(/=== '[^']*'/g, '').matchAll(/'([\w-]+)'/g))
      asked.set(name, file);

check('the sea asks for its sounds by name', asked.size > 40, asked.size);
for (const [name, file] of asked) check(`"${name}" can be heard`, name in made, file);
for (const name of Object.keys(made)) check(`"${name}" has its level`, TRIMS[name] > 0);

finish();
