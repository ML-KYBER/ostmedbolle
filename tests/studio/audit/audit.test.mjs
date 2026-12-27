import { chromium, webkit } from '../../support/browsers.mjs';
import { importPlaces, startSignedIn } from '../../support/studio/server.mjs';
import { writeSheets } from './contact-sheets.mjs';
import { createReport } from './report.mjs';
import { DESKTOPS, NO_ID, PHONES, SCREENS, findIds } from './screens-and-sizes.mjs';
import { pass } from './visit.mjs';

const LANES = Number(process.env.LANES || 4);

const seed = server => {
  try {
    importPlaces(server.env);
    return null;
  } catch (error) {
    return error.message;
  }
};

const report = createReport();
const shots = new Map();
const notes = new Set();

/** Every screen in one size, on a server of its own, so that the sizes can run side by side. */
const visitSize = async (state, [engine, launcher, size]) => {
  const server = await startSignedIn();
  const run = {
    server,
    report,
    shots,
    screens: SCREENS,
    ids: { place: NO_ID, visit: NO_ID, longest: '' },
  };
  if (state === 'filled') {
    const failed = seed(server);
    if (failed) return notes.add(`filled state skipped: ${failed}`);
    run.screens = SCREENS.filter(name => name !== 'login');
    run.ids = await findIds(server);
    const { longest } = run.ids;
    if (longest)
      notes.add(`longest place name in the data: "${longest}" (${longest.length} characters)`);
  }
  await pass(run, state, engine, launcher, [size]);
  await server.close();
};

const views = [
  ...PHONES.map(size => ['webkit', webkit, size]),
  ...[...DESKTOPS, [390, 844]].map(size => ['chromium', chromium, size]),
];
const jobs = ['empty', 'filled'].flatMap(state => views.map(view => () => visitSize(state, view)));
const lane = async () => {
  while (jobs.length) await jobs.shift()();
};
await Promise.all(Array.from({ length: LANES }, lane));

report.conclude(SCREENS, notes);
await writeSheets(shots);
report.finish();
