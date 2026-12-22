'use strict';
const fs = require('fs');
const path = require('path');
const { sheet } = require('./hav/haand.js');

const OUT = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(__dirname, '..', '..', 'site', 'havet', 'art');

const SHEETS = {
  'kaj.svg': [
    'dok',
    'baadhus',
    'skib',
    'kajting',
    'kajpynt',
    'havneliv',
    'horisont',
    'baad',
    'sejl',
  ],
  'folk.svg': ['kaptajn', 'maagen', 'oefolk', 'bollenaut'],
  'hatte.svg': ['hatte'],
  'ting.svg': ['kortsted', 'kortpynt', 'dyr-hav', 'dyr-luft', 'vare', 'post', 'ikoner', 'postkort'],
};

fs.mkdirSync(OUT, { recursive: true });
for (const [file, modules] of Object.entries(SHEETS)) {
  const { symbols, svg } = sheet(modules.flatMap(name => [...require(`./hav/${name}.js`)]));
  fs.writeFileSync(path.join(OUT, file), svg);
  console.log(file, svg.length, 'bytes', symbols.length, 'symbols');
  for (const s of symbols) console.log(' ', s.id, s.view, s.svg.length);
}
