import { chromium, webkit } from '../../support/browsers.mjs';
import { importPlaces, startSignedIn } from '../../support/studio/server.mjs';
import { writeSheets } from './contact-sheets.mjs';
import { createReport } from './report.mjs';
import { DESKTOPS, NO_ID, PHONES, SCREENS, findIds } from './screens-and-sizes.mjs';
import { pass } from './visit.mjs';

const seed = server => {
  try {
    importPlaces(server.env);
    return null;
  } catch (error) {
    return error.message;
  }
};

const visitEverything = async (run, state) => {
  await pass(run, state, 'webkit', webkit, PHONES);
  await pass(run, state, 'chromium', chromium, [...DESKTOPS, [390, 844]]);
};

const server = await startSignedIn();
const report = createReport();
const shots = new Map();
const notes = [];
const run = {
  server,
  report,
  shots,
  screens: SCREENS,
  ids: { place: NO_ID, visit: NO_ID, longest: '' },
};

await visitEverything(run, 'empty');
const failed = seed(server);
const filled = SCREENS.filter(name => name !== 'login');
if (failed) notes.push(`filled state skipped: ${failed}`);
else if (filled.length) {
  run.ids = await findIds(server);
  const { longest } = run.ids;
  if (longest)
    notes.push(`longest place name in the data: "${longest}" (${longest.length} characters)`);
  await visitEverything({ ...run, screens: filled }, 'filled');
}

report.conclude(SCREENS, notes);
await writeSheets(shots);
report.finish();
