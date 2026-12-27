import fs from 'node:fs';
import path from 'node:path';
import { ASSETS, outputTo } from './paths.js';
import { abyssSign } from './street/geyser.js';

const OUT = outputTo(path.join(ASSETS, 'vejskilt.svg'));
const HEIGHT = 152;

const svg = `<svg xmlns="http://www.w3.org/2000/svg"><symbol id="vejskilt" viewBox="0 0 140 ${HEIGHT}">${abyssSign(HEIGHT - 6)}</symbol></svg>\n`;
fs.writeFileSync(OUT, svg);
console.log(path.basename(OUT), svg.length, 'bytes');
