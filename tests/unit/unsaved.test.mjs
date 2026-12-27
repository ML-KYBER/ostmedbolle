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

begin('the code for ratings and votes');
const { browserId, isIdKept } = await import('../../site/kort/js/community/browser-id.js');
const ID = /^[0-9a-f]{64}$/;
for (const [name, refusals] of [
  ['full', { set: true }],
  ['blocked', { set: true, get: true, remove: true }],
]) {
  start(refusals);
  const [first, second] = [browserId(), browserId()];
  check(`stays the same while storage is ${name}`, ID.test(first) && first === second);
  check(`says that it is not kept while storage is ${name}`, isIdKept?.() === false);
}
const older = 'a'.repeat(64);
const { pageStorage } = await import('../../site/assets/js/core/storage.js');
start();
pageStorage?.write('bmo-enhed', older);
check('is saved as before', saved.get('bmo-enhed') === `"${older}"`);
check('is read back', browserId() === older && isIdKept?.());

begin('what could not be saved');
start({ set: true }, { sted: 'a' });
pageStorage?.write('sted', 'b');
check('is read instead of the old value', pageStorage?.read('sted') === 'b');
pageStorage?.remove('sted');
check('can be removed', pageStorage?.read('sted') === null);
start();
pageStorage?.write('sted', 'c');
saved.set('sted', '"d"');
check('gives way when saving works again', pageStorage?.read('sted') === 'd');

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
