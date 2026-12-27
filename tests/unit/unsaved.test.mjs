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

const CONSENT = 'bmo-samtykke';
const TRIAL = 'bmo-samtykke-proeve';
const yes = { v: 1, valg: 'ja', tid: Date.now() - 1000, id: 'x' };
const OLD_YES = { [CONSENT]: yes };
const NOTHING_WORKS = { set: true, get: true, remove: true };
const listeners = {};
globalThis.addEventListener = (type, act) => {
  listeners[type] = act;
};
let pages = 0;
/** The module as a page gets it that has just been opened. */
const openPage = () => import(`../../site/assets/js/privacy/consent-store.js?page=${++pages}`);
const isNo = page => !page.consented() && page.storedConsent()?.valg === 'nej';
const inStore = () => JSON.parse(saved.get(CONSENT) ?? 'null');

begin('a yes');
start({}, OLD_YES);
tab.start();
const written = [];
const { setItem } = localStorage;
localStorage.setItem = (key, value) => {
  written.push([key, value]);
  setItem(key, value);
};
let page = await openPage();
const text = saved.get(CONSENT);
check('counts where a no could be saved', page.consented());
check('is as it was afterwards', saved.get(CONSENT) === text && saved.size === 1);
check('is known without a write', page.saidYes() && written.length === 1);
page.consented();
const triedWith = written.map(([key]) => key).join();
check('is tried on a key of its own', triedWith === `${TRIAL},${TRIAL}`, written);
check('with a new text each time', written[0]?.[1] !== written[1]?.[1], written);
start({ set: true, remove: true }, OLD_YES);
check('stops counting when saving stops working', !page.consented());
start({}, OLD_YES);
check('and counts when it works again', page.consented());
for (const refusals of [{ set: true }, { set: true, remove: true }, NOTHING_WORKS]) {
  start(refusals, OLD_YES);
  page = await openPage();
  check(`does not count when ${Object.keys(refusals)} is refused`, !page.consented());
  check('and stays as it was', saved.get(CONSENT) === text);
}
start({}, OLD_YES);
localStorage.setItem = () => {};
page = await openPage();
check('does not count when a write is lost in silence', !page.consented());
saved.set(TRIAL, written.at(-1)?.[1]);
check('nor because a trial was left behind', !page.consented() && !saved.has(TRIAL));
localStorage.setItem = setItem;
start({ remove: true }, OLD_YES);
check('counts when only the trial cannot go', page.consented() && saved.has(TRIAL));
start({ set: true, remove: true }, { ...OLD_YES, [TRIAL]: 0.5 });
check('and what is left of it proves nothing', !page.consented());
start({}, { ...OLD_YES, [TRIAL]: 0.5 });
check('and it goes with the next trial', page.consented() && !saved.has(TRIAL));
start({ get: true }, OLD_YES);
check('leaves no trial when it cannot be read', !page.consented() && !saved.has(TRIAL));
start({}, OLD_YES);
page = await openPage();
page.saveConsent('ja', 'y');
check('a new one is saved and counts', page.consented() && inStore().id === 'y');
start({ set: true });
page.saveConsent('ja', 'z');
check('one that cannot be saved does not count', !page.consented() && !tab.saved.size);
start({ set: true });
page = await openPage();
check('is not forgotten before it is given', !page.isYesForgotten());
page.saveConsent('ja', 'z');
check('is forgotten when nothing was saved', page.isYesForgotten());
start({}, OLD_YES);
check('but not when another tab has saved an answer', !page.isYesForgotten());

begin('a no');
start({}, OLD_YES);
page = await openPage();
page.saveConsent('nej');
check('is saved as before', inStore().valg === 'nej' && inStore().v === 1 && isNo(page));
check('and the tab holds nothing', !tab.saved.size && !page.isOldYesLeft?.());

start({ set: true }, OLD_YES);
page = await openPage();
page.saveConsent('nej');
check('takes the older yes away when it cannot be saved', isNo(page) && !saved.has(CONSENT));

start({ set: true, remove: true }, OLD_YES);
tab.start();
page = await openPage();
page.saveConsent('nej');
check('holds in the tab when the yes cannot go', isNo(page) && page.isOldYesLeft?.());
const { v, valg, tid } = JSON.parse(tab.saved.get(CONSENT) ?? '{}');
check('in the format of the browser', v === 1 && valg === 'nej' && Number.isFinite(tid));
check('and on the next page', isNo(await openPage()));
start({}, OLD_YES);
page = await openPage();
page.watchNo(() => {});
check('is saved on the next page when saving works', inStore().tid === tid && !tab.saved.size);

start({ set: true, remove: true }, OLD_YES);
tab.start(NOTHING_WORKS);
page = await openPage();
page.watchNo(() => {});
page.saveConsent('nej');
check('holds on the page when the tab refuses too', isNo(page) && page.isOldYesLeft?.());
check('and the next page counts nothing', !(await openPage()).consented());
start({}, OLD_YES);
listeners.pagehide({});
check('is saved when the page is left and saving works', inStore().valg === 'nej');

start({}, OLD_YES);
tab.start();
page = await openPage();
const { getItem } = localStorage;
const no = JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() });
saved.set(CONSENT, no);
localStorage.getItem = key => (key === CONSENT ? JSON.stringify(yes) : getItem(key));
page.consented();
localStorage.getItem = getItem;
check('from another tab stays when this one still sees the yes', saved.get(CONSENT) === no);

start({}, OLD_YES);
page = await openPage();
page.watchNo(() => {});
page.saveConsent('nej');
saved.clear();
listeners.pagehide({});
check('is not written again when the browser is cleared', !saved.size);

const ahead = { ...yes, tid: Date.now() + 3600000 };
start({ set: true, remove: true }, { [CONSENT]: ahead });
tab.start();
page = await openPage();
page.saveConsent('nej');
start({}, { [CONSENT]: ahead });
page.watchNo(() => {});
check('is newer than a yes from before the clock was set back', inStore().valg === 'nej');

start({ set: true, remove: true }, OLD_YES);
tab.start();
page = await openPage();
let changes = 0;
page.watchNo(() => changes++);
page.saveConsent('nej');
start({}, { [CONSENT]: { ...yes, tid: Date.now() + 5 } });
listeners.storage({ key: CONSENT });
check('gives way to a newer yes from another tab', page.consented() && !tab.saved.size);
check('and the page is told', changes === 1, changes);

const newer = JSON.stringify({ ...yes, tid: Date.now() + 5 });
start();
saved.set(CONSENT, newer);
tab.start({}, { [CONSENT]: { v: 1, valg: 'nej', tid: Date.now() } });
page = await openPage();
page.watchNo(() => {});
check('from the tab is not written over a newer yes', saved.get(CONSENT) === newer);
check('and is gone from the tab', !tab.saved.size && page.consented());

for (const [type, event] of [
  ['storage', { key: TRIAL }],
  ['visibilitychange', {}],
  ['pageshow', {}],
]) {
  start({ set: true, remove: true }, OLD_YES);
  tab.start();
  page = await openPage();
  let told = 0;
  page.watchNo(() => told++);
  page.saveConsent('nej');
  listeners[type]?.(event);
  check(`stays in the tab at ${type} while nothing can be saved`, isNo(page) && !told);
  start({}, OLD_YES);
  listeners[type]?.(event);
  check(`is saved at ${type} when saving works`, inStore().valg === 'nej' && !tab.saved.size);
  check('and the page is told once', told === 1, told);
}

start({}, OLD_YES);
tab.start({}, { [CONSENT]: { v: 1, valg: 'nej', tid: Date.now() - 366 * 86400000 } });
check('in the tab is forgotten after a year too', (await openPage()).consented());
tab.start({}, OLD_YES);
start();
check('a yes in the tab is no answer', (await openPage()).storedConsent() === null);
tab.start({}, { [CONSENT]: { v: 1, valg: 'nej', tid: Date.now() } });
page = await openPage();
page.saveConsent('ja', 'y');
check('leaves the tab with a new yes', page.consented() && !tab.saved.size);

finish();
