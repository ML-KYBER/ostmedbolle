import { comesTrue } from '../../support/comes-true.mjs';
import { chromium } from '../../support/browsers.mjs';
import { importPlaces } from '../../support/studio/server.mjs';
import { callAsMember } from '../../support/studio/client.mjs';
import { bmoScore, kitScore } from '../../../studio/public/assets/js/review/score-rule.js';
import { today } from '../../../studio/public/assets/js/review/typed-values.js';
import {
  check,
  forward,
  hashOf,
  newPage,
  open,
  setGrades,
  shared,
  skaerm,
  slider,
  step,
  text,
  value,
  fakeFaceId,
  pressFaceId,
} from './common.mjs';

export async function seedAndOpen() {
  importPlaces(shared.server.env);
  const places = (await callAsMember(shared.server, 'steder')).steder;
  check('seed: the places are in', places.length === 119, places.length);
  shared.rondo = places.find(place => place.navn === 'Rondo');
  shared.sentToApi = [];
  shared.cardWidth = 0;

  shared.chromiumBrowser = await chromium.launch();
  shared.desktop = await newPage(shared.chromiumBrowser, shared.server);
  ({ page: shared.page } = shared.desktop);
  shared.page.on('request', request => {
    if (request.method() === 'POST') {
      shared.sentToApi.push({ url: request.url(), body: request.postData() });
    }
  });
}

async function theGradesStartEmpty() {
  check('step 2: five rows', (await shared.page.locator('.karakter').count()) === 5);
  check(
    'step 2: BMO and KIT wait for the grades',
    (await text(shared.page, '#handling .skive')) === '–' &&
      (await text(shared.page, '#handling .kit b')) === '–',
  );
  check(
    'step 2: the row names the place',
    (await text(shared.page, 'p.hvor')).startsWith('Rondo\nNørrebro'),
    await text(shared.page, 'p.hvor'),
  );
  check(
    'step 2: Videre looks unfinished with no grades',
    (await forward(shared.page).getAttribute('aria-disabled')) === 'true' &&
      (await forward(shared.page).getAttribute('class')).includes('ufaerdig'),
  );
  check(
    'step 2: the place line has the name first and the district under it',
    (await shared.page.locator('p.hvor .navn').innerText()) === 'Rondo' &&
      (await shared.page.locator('p.hvor .sub').innerText()) === 'Nørrebro',
  );
  check(
    'step 2: the preview heading sits level with the place row',
    Math.abs(
      (await shared.page
        .locator('aside.live h2')
        .evaluate(
          node => node.getBoundingClientRect().top + node.getBoundingClientRect().height / 2,
        )) -
        (await shared.page
          .locator('p.hvor')
          .evaluate(
            node => node.getBoundingClientRect().top + node.getBoundingClientRect().height / 2,
          )),
    ) <= 2,
  );
  await forward(shared.page).click({ force: true });
  const shown = await shared.page.locator('.karakter .besked:not([hidden])').count();
  check('step 2: every row shows its message', shown === 5, shown);
  check(
    'step 2: a row names what is missing',
    (await text(shared.page, '.karakter .besked:not([hidden])')) === 'Sæt en karakter.',
  );
}

async function theBunTakesHalves() {
  const bolle = slider(shared.page, 'Bollen');
  check(
    'bun: role and range',
    (await bolle.getAttribute('aria-valuemin')) === '0' &&
      (await bolle.getAttribute('aria-valuemax')) === '6',
  );
  check('bun: unset reads as not set', (await bolle.getAttribute('aria-valuetext')) === 'Ikke sat');
  const buns = bolle.locator('.b');
  check('bun: six buns', (await buns.count()) === 6);
  await buns.nth(2).click();
  check(
    'bun: a tap sets a whole',
    (await value(shared.page, 'Bollen')) === '3',
    await value(shared.page, 'Bollen'),
  );
  check(
    'bun: the number shows beside the title',
    (await text(shared.page, '.karakter-top output')) === '3',
  );
  await buns.nth(2).click();
  check(
    'bun: a second tap on the same bun is a half',
    (await value(shared.page, 'Bollen')) === '2.5',
  );
  check(
    'bun: the half reads with a comma',
    (await bolle.getAttribute('aria-valuetext')) === '2,5 af 6',
  );
  await buns.nth(2).click();
  check('bun: a third tap is the whole again', (await value(shared.page, 'Bollen')) === '3');
  await buns.nth(0).click();
  check('bun: the first bun sets 1', (await value(shared.page, 'Bollen')) === '1');
  await buns.nth(0).click();
  check(
    'bun: a second tap on the first bun is 0.5',
    (await value(shared.page, 'Bollen')) === '0.5',
  );
  await buns.nth(0).click();
  check(
    'bun: a tap on the first bun at a half clears to 0',
    (await value(shared.page, 'Bollen')) === '0',
  );
  check('bun: 0 is a value, not unset', (await bolle.getAttribute('aria-valuetext')) === '0 af 6');
  await bolle.focus();
  const keys = [
    ['ArrowRight', '0.5'],
    ['ArrowRight', '1'],
    ['End', '6'],
    ['ArrowRight', '6'],
    ['Home', '0'],
    ['ArrowLeft', '0'],
    ['PageUp', '1'],
    ['ArrowLeft', '0.5'],
    ['ArrowUp', '1'],
    ['ArrowDown', '0.5'],
    ['PageDown', '0'],
  ];
  for (const [key, expected] of keys) {
    await shared.page.keyboard.press(key);
    check(
      `bun: ${key} gives ${expected}`,
      (await value(shared.page, 'Bollen')) === expected,
      await value(shared.page, 'Bollen'),
    );
  }
  const fills = await buns.evaluateAll(all => all.map(bun => bun.style.getPropertyValue('--f')));
  check(
    'bun: every bun is empty at 0',
    fills.every(fill => fill === '0'),
    fills.join(','),
  );
  await setGrades(shared.page, { Bollen: 5.5, Osten: 5, Smørret: 5.5, Kaffen: 4, 'Det søde': 5 });
  shared.set = await Promise.all(
    ['Bollen', 'Osten', 'Smørret', 'Kaffen', 'Det søde'].map(label => value(shared.page, label)),
  );
}

async function thePreviewFollows() {
  check(
    'bun: the five rows hold the values',
    shared.set.join(',') === '5.5,5,5.5,4,5',
    shared.set.join(','),
  );
  check(
    'step 2: the messages are gone',
    (await shared.page.locator('.karakter .besked:not([hidden])').count()) === 0,
  );
  check(
    'step 2: BMO updates live',
    (await text(shared.page, '#handling .skive')) === '5,3',
    await text(shared.page, '#handling .skive'),
  );
  check(
    'step 2: KIT updates live',
    (await text(shared.page, '#handling .kit b')) === '5,0',
    await text(shared.page, '#handling .kit b'),
  );
  check(
    'step 2: the preview beside it shows the same card',
    (await text(shared.page, 'aside.live .offentlig .skive')) === '5,3',
  );
  check(
    'step 2: Videre looks ready with all five grades',
    (await forward(shared.page).getAttribute('aria-disabled')) === 'false' &&
      !(await forward(shared.page).getAttribute('class')).includes('ufaerdig'),
  );
  shared.cardWidth = await shared.page
    .locator('aside.live .offentlig')
    .evaluate(node => node.getBoundingClientRect().width);
  check(
    'step 2: the preview card is no wider than the public card',
    shared.cardWidth <= 368.5,
    shared.cardWidth,
  );
}

export async function firstSteps() {
  await step('existing place: step 1', async () => {
    await open(shared.page, shared.server, '#ny');
    await skaerm(shared.page, 'ny-sted');
    check(
      'step 1: the address carries the draft',
      /^#ny\/[0-9a-f]{32}\/1$/.test(await hashOf(shared.page)),
      await hashOf(shared.page),
    );
    check(
      'step 1: a quiet line says the draft is not saved while locked',
      (await text(shared.page, '.kladde .gemt')).includes('låst op'),
      await text(shared.page, '.kladde .gemt'),
    );
    check(
      'step 1: the action bar holds the main button',
      (await forward(shared.page).innerText()) === 'Videre',
    );
    check(
      'step 1: Videre looks unfinished with no place, yet stays a live button',
      (await forward(shared.page).getAttribute('aria-disabled')) === 'true' &&
        (await forward(shared.page).getAttribute('class')).includes('ufaerdig') &&
        (await forward(shared.page).evaluate(node => !node.disabled)),
    );
    check(
      'step 1: Videre is at least 260 px wide',
      (await forward(shared.page).evaluate(node => node.getBoundingClientRect().width)) >= 259,
    );
    check(
      'step 1: the preview pane beside the list asks for a place',
      (await text(shared.page, 'aside.live h2')) === 'Sådan ser det ud på kortet' &&
        (await text(shared.page, 'aside.live .offentlig h3')) === 'Vælg et sted',
    );
    check(
      'step 1: the tab bar gives way',
      await shared.page.evaluate(
        () => getComputedStyle(document.querySelector('.faner')).display === 'none',
      ),
    );
    await forward(shared.page).click({ force: true });
    const message = shared.page.locator('#sted-fejl');
    check('step 1: no place gives a message on its field', await message.isVisible());
    check(
      'step 1: the message names the problem',
      (await message.innerText()).startsWith('Vælg et sted'),
    );
    check(
      'step 1: the field is marked invalid',
      (await shared.page
        .locator('input[aria-label="Søg sted eller bydel"]')
        .getAttribute('aria-invalid')) === 'true',
    );
    await shared.page.fill('input[aria-label="Søg sted eller bydel"]', 'rondo');
    const rows = shared.page.locator('ul.valg button.rad');
    check('step 1: the search finds the place', (await rows.count()) === 1, await rows.count());
    check(
      'step 1: the row says district and reviews',
      (await rows.first().innerText()).includes('Nørrebro, 2 anmeldelser'),
      await rows.first().innerText(),
    );
    await rows.first().click();
    check(
      'step 1: the row is marked chosen',
      (await rows.first().getAttribute('aria-pressed')) === 'true',
    );
    check('step 1: the message goes away', !(await message.isVisible()));
    check(
      'step 1: Videre looks ready once a place is chosen',
      (await forward(shared.page).getAttribute('aria-disabled')) === 'false' &&
        !(await forward(shared.page).getAttribute('class')).includes('ufaerdig'),
    );
    check(
      'step 1: the preview shows the chosen place',
      await comesTrue(
        shared.page.waitForFunction(
          () => document.querySelector('aside.live .offentlig h3')?.textContent === 'Rondo',
        ),
      ),
    );
    await forward(shared.page).click({ force: true });
    await skaerm(shared.page, 'ny-karakterer');
    check(
      'step 1: forward goes to step 2',
      /\/2$/.test(await hashOf(shared.page)),
      await hashOf(shared.page),
    );
  });

  await step('existing place: step 2', async () => {
    await theGradesStartEmpty();
    await theBunTakesHalves();
    await thePreviewFollows();
  });

  await step('existing place: back and forward keep the values', async () => {
    await shared.page.locator('header.top a.rund').click();
    await skaerm(shared.page, 'ny-sted');
    check(
      'back: the place is still chosen',
      (await shared.page.locator('ul.valg button.rad.valgt').first().innerText()).startsWith(
        'Rondo',
      ),
    );
    await forward(shared.page).click({ force: true });
    await skaerm(shared.page, 'ny-karakterer');
    const set = await Promise.all(
      ['Bollen', 'Osten', 'Smørret', 'Kaffen', 'Det søde'].map(label => value(shared.page, label)),
    );
    check('forward: the grades are kept', set.join(',') === '5.5,5,5.5,4,5', set.join(','));
    await forward(shared.page).click({ force: true });
    await skaerm(shared.page, 'ny-detaljer');
  });
}

export async function lastSteps() {
  await step('existing place: step 3', async () => {
    const date = shared.page.locator('#f-dato');
    check(
      'step 3: the date starts as today',
      (await date.inputValue()) === today(),
      await date.inputValue(),
    );
    check(
      'step 3: the today chip is pressed',
      (await shared.page.locator('.chip').getAttribute('aria-pressed')) === 'true',
    );
    check(
      'step 3: the empty fields show examples',
      (
        await shared.page
          .locator('#f-ostetype, #f-pris, #f-prisKit, #f-link')
          .evaluateAll(nodes => nodes.map(node => node.placeholder))
      ).join('|') === 'Vesterhavsost|35|108|instagram.com/p/...',
    );
    const gap = await shared.page.evaluate(
      () =>
        document.querySelector('.hemmelig').getBoundingClientRect().top -
        document.querySelector('#f-link').getBoundingClientRect().bottom,
    );
    check('step 3: no room is kept under the link before one is typed', gap < 20, gap);
    check(
      'step 3: the status line offers Lås op and the note box says what is locked',
      (await shared.page.locator('.kladde').getByRole('button', { name: 'Lås op' }).isVisible()) &&
        (await text(shared.page, '.kladde .gemt')) ===
          'Kladden gemmes først, når telefonen er låst op.' &&
        (await text(shared.page, '.hemmelig .laast')) ===
          'Lås telefonen op for at se og skrive den private note.',
    );
    await date.fill('');
    await forward(shared.page).click({ force: true });
    check(
      'step 3: a missing date shows its message',
      await shared.page.locator('#f-dato-fejl').isVisible(),
    );
    await shared.page.locator('.chip').click();
    check('step 3: the chip sets today again', (await date.inputValue()) === today());
    await shared.page.fill('#f-pris', '2001');
    await forward(shared.page).click({ force: true });
    check(
      'step 3: a price over 2000 shows its message',
      await shared.page.locator('#f-pris-fejl').isVisible(),
    );
    await shared.page.fill('#f-pris', '35');
    await shared.page.fill('#f-prisKit', '108,50');
    await shared.page.fill('#f-link', 'hej');
    await shared.page.locator('#f-link').blur();
    check(
      'step 3: a wrong link shows its message',
      await shared.page.locator('#f-link-fejl').isVisible(),
    );
    await shared.page.fill('#f-link', 'https://www.instagram.com/p/Cz1AbCdEfGh/?igsh=abc');
    check(
      'step 3: a good link says so',
      (await text(shared.page, '.fint')).includes('Ligner et opslag'),
      await text(shared.page, '.fint'),
    );
    await shared.page.fill('#f-ostetype', 'Vesterhavsost');
    const options = await shared.page.locator('#ostetyper option').count();
    check('step 3: cheese types already used are suggested', options > 10, options);
    check(
      'step 3: the note waits for the keys',
      (await shared.page.locator('.hemmelig .laast').count()) === 1,
    );
    await forward(shared.page).click({ force: true });
    check(
      'step 3: the corrected messages are gone',
      (await shared.page.locator('.felt .besked:not([hidden])').count()) === 0,
    );
    await skaerm(shared.page, 'ny-udgiv');
  });

  await step('existing place: step 4 and publish', async () => {
    const card = shared.page.locator('.offentlig').first();
    check(
      'step 4: the card names the place',
      (await card.locator('.o-navn').innerText()) === 'Rondo',
    );
    const finalWidth = await card.evaluate(node => node.getBoundingClientRect().width);
    check(
      'step 4: the card is as wide as the preview in step 2',
      Math.abs(finalWidth - shared.cardWidth) <= 1,
      `${finalWidth} vs ${shared.cardWidth}`,
    );
    check(
      'step 4: the main button looks ready',
      (await forward(shared.page).getAttribute('aria-disabled')) === 'false',
    );
    check(
      'step 4: the card shows BMO',
      (await card.locator('.skive').first().innerText()) === '5,3',
    );
    check(
      'step 4: the card shows KIT',
      (await card.locator('.kit b').first().innerText()) === '5,0',
    );
    const facts = await card.locator('.fakta').first().innerText();
    check(
      'step 4: the card shows the prices',
      facts.includes('Bolle med ost: 35 kr.') && facts.includes('Med kaffe og sødt: 109 kr.'),
      facts,
    );
    check('step 4: the card shows the cheese', facts.includes('Osten: Vesterhavsost'), facts);
    check(
      'step 4: the link is normalised',
      (await card.locator('a.btn').first().getAttribute('href')) ===
        'https://www.instagram.com/p/Cz1AbCdEfGh/',
    );
    check(
      'step 4: the earlier visits sit below the new one',
      await comesTrue(
        shared.page.waitForFunction(
          () => document.querySelectorAll('.offentlig .tidl').length === 2,
          null,
          { timeout: 4000 },
        ),
      ),
    );
    check(
      'step 4: the main button says Face ID',
      (await forward(shared.page).innerText()).includes('Udgiv med Face ID'),
    );
    const draftId = (await hashOf(shared.page)).split('/')[1];
    shared.sentToApi.length = 0;
    await fakeFaceId(shared.page);
    await forward(shared.page).click({ force: true });
    await shared.page.waitForSelector('.trin-ark', { timeout: 8000 });
    check(
      'publish: Face ID is asked before anything is saved',
      !shared.sentToApi.some(item => item.url.includes('h=besoeg-gem')),
    );
    await pressFaceId(shared.page);
    await shared.page.waitForSelector('.faerdig', { timeout: 8000 });
    const title = await text(shared.page, '.faerdig h2');
    check(
      'publish: without a way to publish it says saved and waiting',
      title === 'Gemt. Venter på udgivelse.',
      title,
    );
    check(
      'publish: a locked device is told why in the locked message',
      (await text(shared.page, '.faerdig .sub')) ===
        'Denne enhed kan ikke låse op. Kladder og private noter kræver en telefon med Face ID.',
      await text(shared.page, '.faerdig .sub'),
    );
    const saved = shared.sentToApi.find(item => item.url.includes('h=besoeg-gem'));
    check('publish: besoeg-gem was sent', Boolean(saved));
    const sent = JSON.parse(saved?.body ?? '{}');
    check('publish: it targets the place', sent.sted === shared.rondo.id, sent.sted);
    check('publish: the draft id is the uid', sent.besoeg?.uid === draftId, sent.besoeg?.uid);
    check(
      'publish: no place was made for an existing one',
      !shared.sentToApi.some(item => item.url.includes('h=sted-gem')),
    );
    const place = (await callAsMember(shared.server, 'sted', `&id=${shared.rondo.id}`)).sted;
    check('api: Rondo has three visits', place.besog.length === 3, place.besog.length);
    const latest = place.besog.find(visit => visit.uid === draftId);
    check('api: the visit is there under the draft id', Boolean(latest));
    const expected = {
      dato: today(),
      bolle: 5.5,
      smor: 5.5,
      ost: 5,
      kaffe: 4,
      sodt: 5,
      bmo: bmoScore({ bolle: 5.5, smor: 5.5, ost: 5 }),
      kit: kitScore({ bolle: 5.5, smor: 5.5, ost: 5, kaffe: 4, sodt: 5 }),
      ostetype: 'Vesterhavsost',
      pris: 35,
      prisKit: 108.5,
      link: 'https://www.instagram.com/p/Cz1AbCdEfGh/',
      note: null,
    };
    for (const [key, want] of Object.entries(expected)) {
      check(`api: visit ${key}`, latest?.[key] === want, `${latest?.[key]} against ${want}`);
    }
    check(
      'publish: the done card links to the cards of the visit',
      (await shared.page.locator('.faerdig a.btn.ost').getAttribute('href')) ===
        `#instagram/${latest?.id}`,
      await shared.page.locator('.faerdig a.btn.ost').getAttribute('href'),
    );
    const drafts = (await callAsMember(shared.server, 'kladder')).kladder ?? [];
    check('drafts: locked, nothing was written to the server', drafts.length === 0, drafts.length);
  });
}
