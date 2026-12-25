import fs from 'node:fs';
import path from 'node:path';
import { ASSETS, STREET_SPRITE, outputTo } from './paths.js';
import { car } from './heist/car.js';
import { helicopter } from './heist/helicopter.js';
import { barrier, standing } from './heist/posts.js';
import { beam, rotor, tailRotor } from './heist/rotors.js';
import { blink, headlight, lamp, sign, wheel } from './heist/small-parts.js';
import { emptyStar, fullStar } from './heist/stars.js';

const OUT = outputTo(path.join(ASSETS, 'heist.svg'));

const list = [
  ['politibil', 220, 130, car],
  ['politi-skilt', 220, 130, sign],
  ['politi-hjul', 40, 40, wheel],
  ['politi-lampe', 40, 24, lamp],
  ['politi-blink', 120, 90, blink],
  ['politi-lygte', 200, 90, headlight],
  ['helikopter', 260, 150, helicopter],
  ['heli-rotor', 240, 20, rotor],
  ['heli-hale', 40, 40, tailRotor],
  ['heli-lys', 200, 400, beam],
  ['stjerne', 48, 48, fullStar],
  ['stjerne-tom', 48, 48, emptyStar],
  ['betjent', 140, 190, standing],
  ['spaerring', 160, 110, barrier],
];
const svg = `<svg xmlns="http://www.w3.org/2000/svg">${list.map(([id, w, h, draw]) => `<symbol id="${id}" viewBox="0 0 ${w} ${h}"><g stroke-linecap="round" stroke-linejoin="round">${draw().replace(/ stroke-line(cap|join)="round"/g, '')}</g></symbol>`).join('')}</svg>\n`;
const taken = new Set(
  [...fs.readFileSync(STREET_SPRITE, 'utf8').matchAll(/id="([^"]+)"/g)].map(m => m[1]),
);
console.log(
  'collisions',
  list
    .map(l => l[0])
    .filter(id => taken.has(id))
    .join() || 'none',
  'forbidden',
  (
    svg.match(/NaN|undefined|<text|<script|style=|filter|href|url\(|<!--|var\(/g) || ['none']
  ).join(),
);
fs.writeFileSync(OUT, svg);
console.log(svg.length, 'bytes', svg.match(/<symbol/g).length, 'symbols');
