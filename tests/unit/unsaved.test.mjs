import { createSuite } from '../support/suite.mjs';

const { check, begin, finish } = createSuite();

const boxOf = () => {
  const saved = new Map();
  const refusing = {};
  const refuse = what => {
    if (refusing[what]) throw new DOMException('no', 'QuotaExceededError');
  };
  const storage = {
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
  return { saved, storage, start };
};

const { saved, storage: localStorage, start } = boxOf();
const tab = boxOf();
Object.assign(globalThis, { window: globalThis });
for (const [name, value] of Object.entries({ localStorage, sessionStorage: tab.storage }))
  Object.defineProperty(globalThis, name, { value, configurable: true });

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
const { consented, saveConsent, storedConsent, whereNoHolds } =
  await import('../../site/assets/js/privacy/consent-store.js');
const CONSENT = 'bmo-samtykke';
const yes = { v: 1, valg: 'ja', tid: Date.now() - 1000, id: 'x' };
const OLD_YES = { [CONSENT]: yes };
const isNo = () => !consented() && storedConsent()?.valg === 'nej';
const NOTHING_WORKS = { set: true, get: true, remove: true };

start({}, OLD_YES);
tab.start();
check('an older yes counts', consented());
saveConsent('nej');
const kept = JSON.parse(saved.get(CONSENT));
check('a no is saved as before', kept.valg === 'nej' && kept.v === 1 && isNo());
check('and the tab holds nothing', !tab.saved.size && whereNoHolds?.() === null);

start({ set: true }, OLD_YES);
saveConsent('nej');
check('a no that cannot be saved holds', isNo());
check('and takes the older yes away', !saved.has(CONSENT) && whereNoHolds?.() === null);

start({ set: true, remove: true }, OLD_YES);
tab.start();
saveConsent('nej');
check('it holds in the tab when the yes cannot go', isNo() && whereNoHolds?.() === 'tab');
const { v, valg, tid } = JSON.parse(tab.saved.get(CONSENT) ?? '{}');
check('in the format of the browser', v === 1 && valg === 'nej' && Number.isFinite(tid));
start({}, OLD_YES);
saveConsent('nej');
check('a later no is saved and leaves the tab', isNo() && !tab.saved.size && saved.has(CONSENT));

start({}, OLD_YES);
tab.start({}, { [CONSENT]: { v: 1, valg: 'nej', tid: Date.now() - 366 * 86400000 } });
check('a no in the tab is forgotten after a year too', consented());
tab.start({}, { [CONSENT]: yes });
start();
check('a yes in the tab is no answer', storedConsent() === null);

start({ set: true, remove: true }, OLD_YES);
tab.start(NOTHING_WORKS);
saveConsent('nej');
check('it holds on the page when the tab refuses too', isNo() && whereNoHolds?.() === 'page');
start(NOTHING_WORKS);
saveConsent('nej');
check('it holds when everything is blocked', isNo() && whereNoHolds?.() === null);

start();
tab.start({}, { [CONSENT]: { v: 1, valg: 'nej', tid: Date.now() } });
saveConsent('ja', 'y');
check('a new yes is saved and counts', consented() && saved.get(CONSENT).includes('"y"'));
check('and the no is out of the tab', !tab.saved.size);
start({ set: true });
saveConsent('ja', 'z');
check('a yes that cannot be saved does not count', !consented() && !tab.saved.size);

finish();
