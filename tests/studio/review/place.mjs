import { callAsMember } from '../../support/studio/client.mjs';
import { bmoScore, kitScore } from '../../../studio/public/assets/js/review/score-rule.js';
import {
  check,
  forward,
  hashOf,
  open,
  setGrades,
  shared,
  skaerm,
  step,
  text,
  fakeFaceId,
  pressFaceId,
} from './common.mjs';

export async function startFromAPlace() {
  await step('existing place: started from a place', async () => {
    await open(shared.page, shared.server, `#ny?sted=${shared.rondo.id}`);
    await skaerm(shared.page, 'ny-karakterer');
    check(
      'start from a place: lands on step 2',
      /^#ny\/[0-9a-f]{32}\/2$/.test(await hashOf(shared.page)),
      await hashOf(shared.page),
    );
    check(
      'start from a place: the place is filled in',
      (await text(shared.page, 'p.hvor')).includes('Rondo'),
    );
    await open(shared.page, shared.server, '#ny?sted=0123456789abcdef');
    await skaerm(shared.page, 'ny-sted');
    check(
      'start from a place: an unknown place starts at step 1',
      /\/1$/.test(await hashOf(shared.page)),
      await hashOf(shared.page),
    );
  });
}

async function theFormOpens() {
  await open(shared.page, shared.server, '#ny');
  await skaerm(shared.page, 'ny-sted');
  const form = shared.page.locator('#nyt-form');
  check('new place: the form starts closed', !(await form.isVisible()));
  await shared.page.getByRole('button', { name: 'Nyt sted' }).click();
  check('new place: the form opens', await form.isVisible());
  await forward(shared.page).click({ force: true });
  const shown = await shared.page.locator('#nyt-form .besked:not([hidden])').count();
  check('new place: all four fields show a message', shown === 4, shown);
  check(
    'new place: the first one takes focus',
    (await shared.page.evaluate(() => document.activeElement.id)) === 'f-navn',
  );
  await shared.page.fill('#f-navn', 'Test Bageri');
  await shared.page.fill('#f-by', 'Nørrebro');
  await shared.page.fill('#f-lat', '95');
  await shared.page.fill('#f-lon', '12,55');
  await forward(shared.page).click({ force: true });
  check(
    'new place: a latitude out of range says so',
    (await text(shared.page, '#f-lat-fejl')).startsWith('Bredden skal'),
    await text(shared.page, '#f-lat-fejl'),
  );
  await shared.page.fill('#f-lat', 'https://www.google.com/maps/@55.7012,12.5521,17z');
  check(
    'new place: a pasted map link fills both fields',
    (await shared.page.inputValue('#f-lat')) === '55.7012' &&
      (await shared.page.inputValue('#f-lon')) === '12.5521',
    `${await shared.page.inputValue('#f-lat')} ${await shared.page.inputValue('#f-lon')}`,
  );
  await shared.page.fill('#f-lat', '55,6900');
  await shared.page.fill('#f-lon', '');
  await shared.page.fill('#f-lon', '55.69, 12.55');
  await shared.page.locator('#f-lon').blur();
  check(
    'new place: "55.69, 12.55" in one field fills both',
    (await shared.page.inputValue('#f-lat')) === '55.69' &&
      (await shared.page.inputValue('#f-lon')) === '12.55',
    `${await shared.page.inputValue('#f-lat')} ${await shared.page.inputValue('#f-lon')}`,
  );
  await forward(shared.page).click({ force: true });
  await skaerm(shared.page, 'ny-karakterer');
  check(
    'new place: the row names it',
    (await text(shared.page, 'p.hvor')).startsWith('Test Bageri\nNørrebro'),
  );
  const grades = { Bollen: 3, Osten: 4, Smørret: 2, Kaffen: 3, 'Det søde': 6 };
  await setGrades(shared.page, grades);
  shared.bmo = bmoScore({ bolle: 3, ost: 4, smor: 2 });
  shared.kit = kitScore({ bolle: 3, ost: 4, smor: 2, kaffe: 3, sodt: 6 });
  check(
    'new place: BMO live',
    (await text(shared.page, '#handling .skive')) ===
      String(shared.bmo).replace('.', ',') + (Number.isInteger(shared.bmo) ? ',0' : ''),
    await text(shared.page, '#handling .skive'),
  );
  check(
    'new place: KIT live',
    (await text(shared.page, '#handling .kit b')) ===
      String(shared.kit).replace('.', ',') + (Number.isInteger(shared.kit) ? ',0' : ''),
    await text(shared.page, '#handling .kit b'),
  );
}

async function thePinAndAddressAreSet() {
  await forward(shared.page).click({ force: true });
  await skaerm(shared.page, 'ny-detaljer');
  await forward(shared.page).click({ force: true });
  await skaerm(shared.page, 'ny-udgiv');
  check(
    'new place: the card names it',
    (await text(shared.page, '.offentlig .o-navn')) === 'Test Bageri',
  );
  check(
    'new place: the card has no earlier visits',
    (await shared.page.locator('.offentlig .tidl').count()) === 0,
  );
  shared.draftId = (await hashOf(shared.page)).split('/')[1];
  shared.sentToApi.length = 0;
  await fakeFaceId(shared.page);
  await forward(shared.page).click({ force: true });
  await shared.page.waitForSelector('.trin-ark', { timeout: 8000 });
  check('new place: Face ID is asked before anything is saved', shared.sentToApi.length === 0);
  await pressFaceId(shared.page);
  await shared.page.waitForSelector('.faerdig', { timeout: 8000 });
  const order = shared.sentToApi.map(item => item.url.split('h=')[1]?.split('&')[0]);
  check(
    'publish: the place is saved before the visit',
    order.indexOf('sted-gem') >= 0 && order.indexOf('sted-gem') < order.indexOf('besoeg-gem'),
    order.join(','),
  );
  const list = (await callAsMember(shared.server, 'steder')).steder;
  shared.made = list.find(place => place.navn === 'Test Bageri');
  check(
    'api: the new place is there',
    Boolean(shared.made) && shared.made.by === 'Nørrebro' && shared.made.besog === 1,
    JSON.stringify(shared.made),
  );
}

const carriesWhatWasTyped = visit => {
  const typed = {
    uid: shared.draftId,
    bolle: 3,
    ost: 4,
    smor: 2,
    kaffe: 3,
    sodt: 6,
    bmo: shared.bmo,
    kit: shared.kit,
  };
  return Object.entries(typed).every(([name, value]) => visit?.[name] === value);
};

async function theNewPlaceIsOnTheList() {
  const detail = (await callAsMember(shared.server, 'sted', `&id=${shared.made?.id}`)).sted;
  check(
    'api: its position',
    detail?.lat === 55.69 && detail?.lon === 12.55,
    `${detail?.lat} ${detail?.lon}`,
  );
  check('api: its bun art is one of six', detail?.bun >= 1 && detail?.bun <= 6, detail?.bun);
  const visit = detail?.besog?.[0];
  check('api: the visit carries the values', carriesWhatWasTyped(visit), JSON.stringify(visit));
}

async function theNewPlaceIsStored() {
  await thePinAndAddressAreSet();
  await theNewPlaceIsOnTheList();
}

export async function newPlace() {
  await step('new place', async () => {
    await theFormOpens();
    await theNewPlaceIsStored();
  });
}
