import fs from 'node:fs';
import path from 'node:path';
import { ASSETS as OUT } from './paths.js';
import { jacket } from './covers/jacket.js';
import { magnifier } from './covers/magnifier.js';
import { polaroid } from './covers/polaroid.js';
import { rosette } from './covers/rosette.js';

const covers = {
  'ti-ud-af-ti': rosette,
  'bolle-hvor-er-du': magnifier,
  'sig-ost': polaroid,
  'bollen-i-min-jakke': jacket,
};

for (const [slug, draw] of Object.entries(covers)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">${draw()}</svg>\n`;
  const file = path.join(OUT, `omslag-${slug}.svg`);
  fs.writeFileSync(file, svg);
  console.log(path.basename(file), svg.length, 'bytes');
}
