import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../support/paths.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();

/** Studio has an address of its own and loads nothing from anywhere else, so it carries copies. */
const COPIES = [
  ['assets/js/places', 'js/review', ['score-rule.js']],
  ['kort/js/map', 'map', ['tile-archive.js']],
  ['kort', 'map', ['stil.js', 'LICENSE-basemaps.txt']],
  ['kort/lib', 'map', ['maplibre-gl.mjs', 'maplibre-gl-worker.mjs', 'maplibre-gl.css']],
  ['assets', 'art', [1, 2, 3, 4, 5, 6].map(number => `bun-${number}.svg`)],
  ['assets', 'art', ['bmo-logo.webp', 'app-180.png', 'favicon.png']],
  ['assets', 'fonts', ['dm-sans.woff2', 'caveat-brush-400.woff2']],
];

for (const [from, to, names] of COPIES)
  for (const name of names) {
    const ours = readFileSync(path.join(ROOT, 'site', from, name));
    const copy = readFileSync(path.join(ROOT, 'studio/public/assets', to, name));
    check(`${name} is the same on the site and in Studio`, ours.equals(copy));
  }

finish();
