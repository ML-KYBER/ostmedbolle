import { fileURLToPath } from 'node:url';
import { dropTornDown } from './areas.mjs';
import { checkTiles } from './check.mjs';
import { findEdges } from './edges.mjs';
import { writeArray } from './files.mjs';
import { writeHorizons } from './horizons.mjs';
import { joinEdges } from './join.mjs';
import { loadTriangles } from './sources.mjs';
import { drawHeights, findGround, findRoofs } from './surface.mjs';
import { encodeTiles, writeArchive } from './tiles.mjs';
import { dropCovered, keepReaching } from './trim.mjs';

const ROOT = new URL('../../../', import.meta.url);
const WORK = fileURLToPath(new URL('.tmp/skygge', ROOT));
const ARCHIVE = fileURLToPath(new URL('site/kort/tiles/skygge.pmtiles', ROOT));
const CREDIT =
  'Soldata 3D København, Københavns Kommune; 3D bymodel, Frederiksberg Kommune; CC BY 4.0; ændret';

const started = performance.now();

const report = (...parts) =>
  console.log(`${((performance.now() - started) / 1000).toFixed(0).padStart(4)} s`, ...parts);

const measureRoofs = async () => {
  const triangles = await loadTriangles(WORK);
  report(triangles.length / 9, 'triangles read');
  return dropTornDown(findRoofs(triangles, findGround(triangles)));
};

const roofs = await measureRoofs();
report(roofs.length / 9, 'roof triangles');
const heights = drawHeights(roofs);
writeArray(`${WORK}/heights.u16`, heights);
report('heights drawn');

let edges = findEdges(roofs, heights);
report(edges.length / 6, 'edges that cast a shadow');
edges = joinEdges(edges);
report(edges.length / 6, 'after joining pieces on one line');
edges = await keepReaching(edges, heights);
report(edges.length / 6, 'reach open ground');
edges = await dropCovered(edges, heights);
report(edges.length / 6, 'add shadow of their own');
writeArray(`${WORK}/edges.f64`, edges);

const tiles = encodeTiles(edges);
const size = writeArchive(ARCHIVE, tiles, { name: 'skygge', attribution: CREDIT });
report(
  `${tiles.length} tiles, ${(size / 1e6).toFixed(2)} MB, at most ${Math.max(...tiles.map(tile => tile.count))} edges in one`,
);
checkTiles(tiles, heights);
report('checked against the full model');
report(writeHorizons(heights), 'places with a skyline');
