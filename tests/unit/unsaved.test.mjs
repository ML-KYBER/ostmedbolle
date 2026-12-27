import { createSuite } from '../support/suite.mjs';

const { check, begin, finish } = createSuite();

const saved = new Map();
const refusing = { set: false, remove: false, get: false };
const refuse = what => {
  if (refusing[what]) throw new DOMException('no', 'QuotaExceededError');
};
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: key => {
    refuse('get');
    return saved.get(key) ?? null;
  },
  setItem: (key, value) => {
    refuse('set');
    saved.set(key, String(value));
  },
  removeItem: key => {
    refuse('remove');
    saved.delete(key);
  },
};
const start = (refusals = {}, store = {}) => {
  Object.assign(refusing, { set: false, remove: false, get: false }, refusals);
  saved.clear();
  for (const [key, value] of Object.entries(store)) saved.set(key, JSON.stringify(value));
};

const { browserId, ownMarks } = await import('../../site/kort/js/community/browser-id.js');
const ID = /^[0-9a-f]{64}$/;
const RATINGS = 'bmo-bedom';
const older = 'a'.repeat(64);
const saveCode = () => JSON.parse(saved.get('bmo-enhed') ?? 'null');
const saveRatings = () => Object.keys(JSON.parse(saved.get(RATINGS) ?? '{}')).join();

begin('the code for ratings and votes');
start({}, { 'bmo-enhed': older });
check('is read back', browserId() === older);
start();
const made = browserId();
check('is saved when it is made', ID.test(made) && saveCode() === made && browserId() === made);
start({ set: true });
const standIn = browserId();
check('stays the same while storage is full', ID.test(standIn) && browserId() === standIn);
start({ set: true, get: true, remove: true });
check('stays the same while storage is blocked', browserId() === standIn);

begin('what the visitor has rated');
start({ set: true });
ownMarks.write(RATINGS, { juno: 1 });
check('is read although it is not saved', ownMarks.read(RATINGS)?.juno === 1);
check('and says so', !ownMarks.isKept(RATINGS));
start({}, { 'bmo-enhed': older });
ownMarks.write(RATINGS, { juno: 1, hart: 1 });
check('is not saved beside the code of another tab', !saved.has(RATINGS) && saveCode() === older);
check('and keeps its own code', browserId() === standIn && !ownMarks.isKept(RATINGS));
start();
ownMarks.write(RATINGS, { juno: 1, hart: 1 });
check('is saved with its code when saving works again', saveRatings() === 'juno,hart');
check('and the code is the one that was sent', saveCode() === standIn && ownMarks.isKept(RATINGS));
start({ set: true }, { 'bmo-enhed': older });
ownMarks.write(RATINGS, { juno: 1 });
check('says so when only the list cannot be saved', !ownMarks.isKept(RATINGS));

begin('the answer about statistics');
const { consented, isOldYesLeft, saveConsent, storedConsent } =
  await import('../../site/assets/js/privacy/consent-store.js');
const yes = { v: 1, valg: 'ja', tid: Date.now() - 1000, id: 'x' };
start({}, { 'bmo-samtykke': yes });
check('an older yes counts', consented());
saveConsent('nej');
const stored = JSON.parse(saved.get('bmo-samtykke'));
check('a no is saved as before', stored.valg === 'nej' && stored.v === 1 && !consented());
start({ set: true }, { 'bmo-samtykke': yes });
saveConsent('nej');
check('a no that cannot be saved holds', !consented() && storedConsent()?.valg === 'nej');
check('and takes the older yes away', !saved.has('bmo-samtykke') && !isOldYesLeft?.());
start({ set: true, remove: true }, { 'bmo-samtykke': yes });
saveConsent('nej');
check('it holds when the yes cannot be taken away', !consented() && isOldYesLeft?.());
start({ set: true, get: true, remove: true });
saveConsent('nej');
check('it holds when storage is blocked', !consented() && !isOldYesLeft?.());
start();
saveConsent('ja', 'y');
check('a new yes is saved and counts', consented() && saved.get('bmo-samtykke').includes('"y"'));
start({ set: true });
saveConsent('ja', 'z');
check('a yes that cannot be saved does not count', !consented());

finish();
