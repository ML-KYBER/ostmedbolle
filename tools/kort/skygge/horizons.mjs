import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { flere } from '../../../site/kort/flere.js';
import { steder } from '../../../site/kort/steder.js';
import { rebuiltAreas } from './areas.mjs';
import { readShared } from './files.mjs';
import { measurePlaces } from './places.mjs';

const ROOT = new URL('../../../', import.meta.url);
const HEIGHTS = fileURLToPath(new URL('.tmp/skygge/heights.u16', ROOT));
const OUTPUT = new URL('site/kort/horisonter.js', ROOT);

const corrections = JSON.parse(readFileSync(new URL('doere.json', import.meta.url)));

export const writeHorizons = heights => {
  const lines = measurePlaces([...steder, ...flere], heights, corrections).map(
    ({ slug, door: [lon, lat], horizon }) =>
      `  '${slug}': [${lon.toFixed(6)}, ${lat.toFixed(6)}, '${horizon}'],\n`,
  );
  const quarters = rebuiltAreas.map(
    ({ navn, lon, lat, radius }) =>
      `  { navn: '${navn}', lat: ${lat}, lon: ${lon}, radius: ${radius} },\n`,
  );
  writeFileSync(
    OUTPUT,
    `export const horisonter = {\n${lines.join('')}};\n\nexport const nybyg = [\n${quarters.join('')}];\n`,
  );
  return lines.length;
};

if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log(writeHorizons(readShared(HEIGHTS, Uint16Array)), 'places with a skyline');
