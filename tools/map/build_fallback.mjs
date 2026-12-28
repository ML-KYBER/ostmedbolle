import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyPublication } from '../../site/assets/js/places/publication.js';
import { stationer } from '../../site/kort/stationer.js';

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const source = process.argv[2] || 'https://ostmedbolle.dk/api/steder.php';

const response = await fetch(source);
if (response.status !== 200) {
  console.error(`No publication at ${source} (HTTP ${response.status}); steder.js is unchanged.`);
  process.exit(1);
}
const result = await verifyPublication(await response.text(), {
  stationCount: stationer.length,
}).catch(error => {
  console.error(`Publication rejected (${error.message}); steder.js is unchanged.`);
  process.exit(1);
});
if (!result.signed || result.dropped) {
  console.error(
    `Publication ${result.nr} did not pass every check (signed ${result.signed}, dropped ${result.dropped}); steder.js is unchanged.`,
  );
  process.exit(1);
}
const json = value => JSON.stringify(value);
fs.writeFileSync(
  path.join(root, 'site/kort/steder.js'),
  `export const steder = ${json(result.places)};\n`,
);
fs.writeFileSync(
  path.join(root, 'site/kort/udgivelse.js'),
  `export const udgivelse = ${result.nr};\n`,
);
fs.writeFileSync(
  path.join(root, 'site/api/steder.json'),
  `${json(Object.fromEntries(result.places.map(place => [place.slug, place.lukket ? 0 : 1])))}\n`,
);
console.log(
  `Publication ${result.nr} from ${result.tid}: ${result.places.length} places written to site/kort/steder.js and site/api/steder.json, its number to site/kort/udgivelse.js.`,
);
