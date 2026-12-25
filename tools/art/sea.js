import fs from 'node:fs';
import path from 'node:path';
import { sheet } from './sea/hand.js';
import { SITE, outputTo } from './paths.js';

const OUT = outputTo(path.join(SITE, 'havet', 'art'));

const SHEETS = {
  'kaj.svg': [
    'dock',
    'boathouse',
    'ship',
    'quay-things',
    'quay-decor',
    'harbour-life',
    'horizon',
    'boat',
    'sail',
  ],
  'folk.svg': ['captain', 'gulls', 'islanders', 'bollenaut'],
  'hatte.svg': ['hats'],
  'ting.svg': [
    'chart-places',
    'chart-decor',
    'sea-animals',
    'air-animals',
    'wares',
    'post',
    'icons',
    'postcard',
  ],
};

fs.mkdirSync(OUT, { recursive: true });
for (const [file, modules] of Object.entries(SHEETS)) {
  const drawings = [];
  for (const name of modules) drawings.push(...(await import(`./sea/${name}.js`)).default);
  const { symbols, svg } = sheet(drawings);
  fs.writeFileSync(path.join(OUT, file), svg);
  console.log(file, svg.length, 'bytes', symbols.length, 'symbols');
  for (const s of symbols) console.log(' ', s.id, s.view, s.svg.length);
}
