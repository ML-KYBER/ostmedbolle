import fs from 'node:fs';
import path from 'node:path';
import * as kit from './street.js';
import { ASSETS, outputTo } from './paths.js';

const OUT = outputTo(path.join(ASSETS, 'kvarter.svg'));

const modules = [
  'back-row',
  'pavement',
  'gateway',
  'advert-column',
  'spruce',
  'pump',
  'tree',
  'hedge',
  'basket',
  'hanging-basket',
  'plank-fence',
  'cliff',
  'cargo-bike',
  'gull',
  'pigeon',
  'cat',
  'harbour',
];
const list = [];
for (const name of modules) {
  const { default: drawingsOf } = await import(`./quarter/${name}.js`);
  list.push(...drawingsOf(kit));
}

const symbols = list.map(([id, view, draw, open]) => {
  const content = draw().replace(/ stroke-line(cap|join)="round"/g, '');
  return {
    id,
    svg: `<symbol id="${id}"${open ? ' overflow="visible"' : ''} viewBox="${view}"><g stroke-linecap="round" stroke-linejoin="round">${content}</g></symbol>`,
  };
});
const sprite = `<svg xmlns="http://www.w3.org/2000/svg">${symbols.map(s => s.svg).join('')}</svg>\n`;
const bad = sprite.match(
  /NaN|undefined|<text|<script|style=|filter|href|url\(|clip|Gradient| id="[^"]*"[^>]*id=|<!--/g,
);
if (bad) throw new Error(`forbidden in the sprite: ${bad.join()}`);

if (import.meta.main) {
  fs.writeFileSync(OUT, sprite);
  console.log(path.basename(OUT), sprite.length, 'bytes', symbols.length, 'symbols');
  for (const s of symbols) console.log(s.id, s.svg.length);
}

export { symbols, sprite };
