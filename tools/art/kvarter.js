'use strict';
const fs = require('fs');
const path = require('path');
const kit = require('./gade.js');

const OUT = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(__dirname, '..', '..', 'site', 'assets', 'kvarter.svg');

const modules = [
  'bagraekke',
  'fortov',
  'port',
  'soejle',
  'gran',
  'pumpe',
  'trae',
  'haek',
  'kurv',
  'ampel',
  'plankevaerk',
  'klippe',
  'ladcykel',
  'maage',
  'due',
  'kat',
  'havn',
];
const list = modules.flatMap(name => require(`./bygade/${name}.js`)(kit));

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

if (require.main === module) {
  fs.writeFileSync(OUT, sprite);
  console.log(path.basename(OUT), sprite.length, 'bytes', symbols.length, 'symbols');
  for (const s of symbols) console.log(s.id, s.svg.length);
}

module.exports = { symbols, sprite };
