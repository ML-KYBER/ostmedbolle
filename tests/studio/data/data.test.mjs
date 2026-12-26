import fs from 'node:fs';
import path from 'node:path';
import { startStudio, portFreed } from '../../support/studio/server.mjs';
import {
  admin,
  check,
  count,
  data,
  finish,
  importFile,
  importText,
  port,
  scratch,
  serverLog,
} from './common.mjs';
import { readingPlaces, thePublicLeaves, whoMayRead } from './what-is-read.mjs';
import { changingPlaces, changingVisits } from './changing-places-and-visits.mjs';
import { draftsAndHiding, theBinAndUndo } from './hiding-the-bin-and-undo.mjs';
import { purgingAndExporting, staleFaceId } from './purge-export-and-step-up.mjs';

fs.writeFileSync(importFile, importText);

const importRun = admin(['importer', importFile]);

check('import: first import exits 0', importRun.status === 0, importRun.stdout + importRun.stderr);

check(
  'import: says 119 places and 121 visits',
  /119 steder og 121 bes/.test(importRun.stdout),
  importRun.stdout,
);

check(
  'import: 119 places and 121 visits stored',
  count('sted') === 119 && count('besoeg') === 121,
  [count('sted'), count('besoeg')],
);

const secondRun = admin(['importer', importFile]);

check(
  'import: refuses when places exist',
  secondRun.status === 1 && count('sted') === 119,
  secondRun.stdout,
);

check('import: usage without a file', admin(['importer']).status === 2);

check(
  'import: unreadable file',
  admin(['importer', path.join(scratch, 'findes-ikke.json')]).status === 2,
);

const againRun = admin(['importer', '--igen', importFile]);

check(
  'import: --igen on an empty bin imports again',
  againRun.status === 0 && count('sted') === 119 && count('besoeg') === 121,
  againRun.stdout,
);

const brokenFile = path.join(scratch, 'skadet.json');

const broken = JSON.parse(importText);

broken.steder[0].besog[0].bmo = 1.1;

fs.writeFileSync(brokenFile, JSON.stringify(broken));

const brokenRun = admin(['importer', '--igen', brokenFile]);

check(
  'import: a score that does not match the rule stops the import and changes nothing',
  brokenRun.status === 1 && count('sted') === 119 && count('besoeg') === 121,
  brokenRun.stderr,
);

const ryd0 = admin(['ryd']);

check(
  'ryd: empty bin purges nothing',
  ryd0.status === 0 && /Ryddet: 0/.test(ryd0.stdout),
  ryd0.stdout,
);

const server = await startStudio({
  port,
  data,
  env: { STUDIO_TEST: '1' },
  onError: chunk => serverLog.push(String(chunk)),
});

try {
  await whoMayRead();
  await thePublicLeaves();
  await readingPlaces();
  await changingPlaces();
  await changingVisits();
  await draftsAndHiding();
  await theBinAndUndo();
  await purgingAndExporting();
  await staleFaceId();
} finally {
  await server.close();
}

check('port is free again', await portFreed(port));

finish();
