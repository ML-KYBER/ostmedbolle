import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import {
  closeOver,
  openCard,
  openOver,
  save,
  store,
  noProblems,
} from '../../../support/games/name-card.mjs';
import { KEY_SHAPE, makeStub } from '../../../support/games/name-stub.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';

const BASE = await siteAddress();
const TAKEN = 'Det navn er optaget. Prøv et andet.';
const { check, finish } = createSuite();

const junkAndRefusal = async (browser, device, label) => {
  let text;
  const stub = makeStub();
  const junk = await openCard(browser, BASE, device, stub, {
    store: {
      'bmo-navne': JSON.stringify([
        '<img src=x onerror=alert(1)>',
        'Kaj',
        'Kaj',
        'a',
        { x: 1 },
        'Zoé',
      ]),
      'bmo-navnekode': 'abcd-efgh-jkln-pqrs',
      'bmo-navn': '<b>x</b>',
    },
  });
  await openOver(junk.page);
  const rows = await junk.page.$$eval('.nm-pick', b => b.map(x => x.textContent));
  const html = await junk.page.evaluate(() => document.querySelector('.nm-own').innerHTML);
  check(
    `${label}: junk in storage is dropped`,
    rows.join() === 'Kaj,Zoé' && !html.includes('<img'),
    rows,
  );
  check(`${label}: junk last name not prefilled`, (await junk.page.inputValue('.nm')) === '');
  await noProblems(check, `${label}: junk problems`, junk);
  await junk.close();

  const refuse = await openCard(browser, BASE, device, stub, { refuse: true });
  await openOver(refuse.page);
  text = await save(refuse.page, 'Nilla');
  const keyText = await refuse.page.$eval('.saved .nm-kode', e => e.textContent).catch(() => '');
  const kept = await store(refuse.page);
  check(
    `${label}: storage refuses: saved, code still shown, nothing stored`,
    text.startsWith('Gemt. Navnet er dit.') &&
      KEY_SHAPE.test(keyText.replace(/-/g, '')) &&
      !kept.kode,
    keyText,
  );
  await closeOver(refuse.page);
  await openOver(refuse.page);
  text = await save(refuse.page, 'Nilla');
  check(
    `${label}: second save in the same page keeps ownership`,
    /^Gemt\./.test(text) && text !== TAKEN,
    text,
  );
  await noProblems(check, `${label}: refusal problems`, refuse);
  await refuse.close();
};

const SIZES = [
  ['desk', { viewport: { width: 1440, height: 900 } }],
  ['390', { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }],
];

for (const [name, engine] of [
  ['chromium', chromium],
  ['webkit', webkit],
]) {
  const browser = await engine.launch();
  for (const [size, device] of SIZES) await junkAndRefusal(browser, device, `${name} ${size}`);
  await browser.close();
}
finish();
