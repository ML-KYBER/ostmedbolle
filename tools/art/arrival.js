import fs from 'node:fs';
import path from 'node:path';
import { ASSETS, outputTo } from './paths.js';
import { sheet } from './sea/hand.js';

const OUT = outputTo(path.join(ASSETS, 'ankomst.svg'));
const MODULES = ['town-gate', 'capsule', 'quay-edge', 'open-sea', 'mooring', 'paving', 'gulls'];

const drawings = [];
for (const name of MODULES) drawings.push(...(await import(`./arrival/${name}.js`)).default);

const { symbols, svg } = sheet(drawings);
fs.writeFileSync(OUT, svg);
console.log(path.basename(OUT), svg.length, 'bytes', symbols.length, 'symbols');
for (const { id, view, svg: symbol } of symbols) console.log(id, view, symbol.length);
