import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { KEY_SHAPE, makeStub } from '../../../support/games/name-stub.mjs';
import {
  closeOver,
  openCard,
  layoutOk,
  openOver,
  save,
  serverOwns,
  store,
  noProblems,
} from '../../../support/games/name-card.mjs';
import { RESULTS } from '../../../support/paths.mjs';
import { siteAddress } from '../../../support/server.mjs';
import { createSuite } from '../../../support/suite.mjs';

const BASE = await siteAddress();
const SHOTS = path.join(RESULTS, 'names');
const TEXT = {
  taken: 'Det navn er optaget. Prøv et andet.',
  format: 'Navnet skal være 3 til 12 tegn: bogstaver, tal, mellemrum eller bindestreg.',
  limit: 'Du har allerede tre navne i denne browser.',
  code: 'Koden passer ikke.',
  released: 'Navnet er slettet.',
  confirm: 'Slet navnet og dets scores?',
};
const { check, finish } = createSuite();

const sheetShot = async (page, name) => {
  const card = await page.$('.over .card');
  await card.screenshot({ path: path.join(SHOTS, `${name}.png`) });
};

const firstSave = async (page, tag, stub) => {
  let text;
  await openOver(page);
  const form = await page.evaluate(() => ({
    label: document.querySelector('.save label').textContent,
    hint: document.querySelector('.nm-hint').textContent,
    note: document.querySelector('.nm-note').textContent,
    noteHidden: document.querySelector('.nm-note').hidden,
    ownHidden: document.querySelector('.nm-own').hidden,
    value: document.querySelector('.nm').value,
    max: document.querySelector('.nm').maxLength,
    describedBy: document.querySelector('.nm').getAttribute('aria-describedby'),
  }));
  check(`${tag}: label and 12 character field`, form.label === 'Dit navn' && form.max === 12);
  check(`${tag}: hint`, form.hint === '3 til 12 tegn. Brug ikke dit rigtige navn.', form.hint);
  check(
    `${tag}: first save note shown, no own names yet`,
    form.note === 'Navnet bliver dit. Din browser gemmer en kode, der viser, at det er dig.' &&
      !form.noteHidden &&
      form.ownHidden,
  );
  check(`${tag}: old 3 letter name prefilled`, form.value === 'ABC', form.value);
  const before = await store(page);
  check(`${tag}: no key in storage before the save click`, !before.kode && !before.navne);
  check(`${tag}: form fits the card`, (await layoutOk(page)).bad.length === 0);
  await sheetShot(page, `${tag}-1-form`);

  text = await save(page, 'a!b');
  check(`${tag}: short name refused in the browser`, text === TEXT.format, text);
  check(`${tag}: no key after a refused name`, !(await store(page)).kode);
  const typed = await page.evaluate(() => {
    const input = document.querySelector('.nm');
    input.value = 'a b!?-c<d>';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return input.value;
  });
  check(`${tag}: input keeps only name characters`, typed === 'a b-cd', typed);
  const sentBefore = stub.log.filter(l => l.body && l.body.action === 'submit').length;

  text = await save(page, 'ABC');
  const kodeEl = await page.$('.saved .nm-kode');
  const shownKey = kodeEl ? await kodeEl.textContent() : '';
  const after = await store(page);
  check(
    `${tag}: first save message`,
    text.startsWith('Gemt. Navnet er dit. Din navnekode: ') &&
      text.includes('Skriv den ned, så du kan få navnet igen på en ny telefon.'),
  );
  check(
    `${tag}: code shown as four groups`,
    KEY_SHAPE.test(shownKey.replace(/-/g, '')) && /^\w{4}(-\w{4}){3}$/.test(shownKey),
    shownKey,
  );
  check(
    `${tag}: key and name written after the server accepted`,
    after.kode === shownKey.replace(/-/g, '') && after.navne === '["ABC"]' && after.navn === 'ABC',
    after,
  );
  const mine = await page.$$eval('.board li.me .nn', els => els.map(e => e.textContent));
  check(`${tag}: own row on the board`, mine.includes('ABC'), mine);
  check(`${tag}: saved view fits the card`, (await layoutOk(page)).bad.length === 0);
  await sheetShot(page, `${tag}-2-saved`);
  const code = after.kode;
  const sent = stub.log.filter(l => l.body && l.body.action === 'submit');
  check(
    `${tag}: key sent only with the save`,
    sent.length === sentBefore + 1 && sent[sent.length - 1].body.kode === code,
  );
  check(
    `${tag}: key sent nowhere else`,
    !stub.log.some(l => l.body && l.body.action !== 'submit' && l.body.kode),
  );
  return code;
};

const takenName = async (browser, device, stub, tag) => {
  let text;
  const second = await openCard(browser, BASE, device, stub);
  await openOver(second.page);
  text = await save(second.page, 'abc');
  const other = await store(second.page);
  const stillOpen = await second.page.evaluate(() => !document.querySelector('.save').hidden);
  check(`${tag}: a taken name is refused, form stays`, text === TEXT.taken && stillOpen, text);
  check(`${tag}: no key after a taken name`, !other.kode && !other.navne && !other.navn);
  check(
    `${tag}: focus back in the name field`,
    (await second.page.evaluate(() => document.activeElement.id)) === 'nm',
  );
  text = await save(second.page, 'Å-bleskive');
  check(
    `${tag}: another name works on the other browser`,
    text.startsWith('Gemt. Navnet er dit.'),
    text,
  );
  await closeOver(second.page);
  await noProblems(check, `${tag}: second browser problems`, second);
  await second.close();
};

const ownNames = async (page, tag, code) => {
  let text;
  await closeOver(page);
  await openOver(page);
  const again = await page.evaluate(() => ({
    value: document.querySelector('.nm').value,
    noteHidden: document.querySelector('.nm-note').hidden,
    own: [...document.querySelectorAll('.nm-pick')].map(b => b.textContent),
    slips: [...document.querySelectorAll('.nm-slip')].map(b => b.textContent),
  }));
  check(
    `${tag}: second visit: name prefilled, note gone, own names`,
    again.value === 'ABC' && again.noteHidden && again.own.join() === 'ABC',
    again,
  );
  check(`${tag}: Slip navnet button`, again.slips.join() === 'Slip navnet');
  text = await save(page, 'ABC');
  check(
    `${tag}: later save has no code`,
    /^Gemt\. Du er nr\. \d+ i dag\.$/.test(text) && !(await page.$('.saved .nm-kode')),
    text,
  );
  await closeOver(page);

  const names = ['Olle', 'Pia'];
  for (const name of names) {
    await openOver(page);
    text = await save(page, name);
    check(`${tag}: name ${name} saved`, text.startsWith('Gemt'), text);
    await closeOver(page);
  }
  await openOver(page);
  text = await save(page, 'Zed');
  const owned = JSON.parse((await store(page)).navne);
  check(`${tag}: fourth name refused`, text === TEXT.limit && owned.length === 3, { text, owned });
  const { navne } = await store(page);
  check(`${tag}: three names kept, no fourth`, navne === '["ABC","Olle","Pia"]', navne);
  await page.click('.nm-pick >> nth=1');
  check(`${tag}: tapping an own name fills the field`, (await page.inputValue('.nm')) === 'Olle');
  check(
    `${tag}: no focus ring after a click`,
    await page.evaluate(
      () => !document.activeElement.matches('.nm-pick:focus-visible, .nm-slip:focus-visible'),
    ),
  );
  check(`${tag}: three names fit the card`, (await layoutOk(page)).bad.length === 0);
  await releaseThird(page, tag, code);
};

const releaseThird = async (page, tag, code) => {
  const list = await page.$$eval('.nm-own li', items => items.map(i => i.textContent));
  check(`${tag}: three rows`, list.length === 3, list);
  await page.click('.nm-slip >> nth=2');
  const armed = await page.textContent('.nm-slip.sure');
  check(`${tag}: first press asks`, armed === TEXT.confirm, armed);
  check(
    `${tag}: confirm label fits`,
    (await layoutOk(page)).bad.length === 0 && !(await layoutOk(page)).overflow,
  );
  await sheetShot(page, `${tag}-3-names`);
  await page.click('.nm-slip.sure');
  await page.waitForFunction(
    () => document.querySelector('.saved').textContent === 'Navnet er slettet.',
  );
  const gone = await store(page);
  check(
    `${tag}: Pia deleted in the browser and on the server`,
    gone.navne === '["ABC","Olle"]' && !(await serverOwns(page, code)).includes('Pia'),
    gone,
  );
  await closeOver(page);
};

const recovery = async (browser, device, stub, tag, code) => {
  const third = await openCard(browser, BASE, device, stub);
  await openOver(third.page);
  await third.page.click('.nm-har summary');
  await sheetShot(third.page, `${tag}-4-recover-open`);
  const wrongShape = async value => {
    await third.page.fill('#nm-kode', value);
    await third.page.click('.nm-hent');
    await third.page.waitForFunction(() => !document.querySelector('.nm-hent').disabled);
    return third.page.textContent('.nm-fund');
  };
  check(`${tag}: a code of the wrong shape is refused`, (await wrongShape('abc')) === TEXT.code);
  check(
    `${tag}: an unknown code is refused`,
    (await wrongShape('ABCD-EFGH-JKLM-NPQR')) === TEXT.code,
  );
  check(`${tag}: no key kept after a wrong code`, !(await store(third.page)).kode);
  const spaced = `${code.slice(0, 4).toLowerCase()} ${code.slice(4, 8)}-${code.slice(8, 12)} ${code.slice(12)}`;
  const found = await wrongShape(spaced);
  check(`${tag}: recovery by code`, found === 'Du har fået 2 navne tilbage.', found);
  const recovered = await store(third.page);
  check(
    `${tag}: recovered key and names stored`,
    recovered.kode === code && recovered.navne === '["ABC","Olle"]',
  );
  check(`${tag}: field filled with the first name`, (await third.page.inputValue('.nm')) === 'ABC');
  check(
    `${tag}: own names listed after recovery`,
    (await third.page.$$eval('.nm-pick', b => b.length)) === 2 &&
      (await third.page.$eval('.nm-note', n => n.hidden)),
  );
  await sheetShot(third.page, `${tag}-5-recovered`);
  const text = await save(third.page, 'Olle');
  check(`${tag}: recovered browser saves under its own name`, /^Gemt/.test(text), text);
  await closeOver(third.page);
  await openOver(third.page);
  await third.page.focus('.nm-slip >> nth=0');
  await third.page.keyboard.press('Enter');
  const kbArmed = await third.page.textContent('.nm-slip.sure');
  await third.page.keyboard.press('Enter');
  await third.page.waitForFunction(
    () => document.querySelector('.saved').textContent === 'Navnet er slettet.',
  );
  check(
    `${tag}: delete by keyboard, focus goes to the field`,
    kbArmed === TEXT.confirm &&
      (await third.page.evaluate(() => document.activeElement.id)) === 'nm',
  );
  await third.page.click('.nm-slip');
  await third.page.click('.nm-slip.sure');
  await third.page.waitForFunction(() => !localStorage.getItem('bmo-navnekode'));
  const empty = await store(third.page);
  check(
    `${tag}: deleting the last name removes the key`,
    !empty.kode && !empty.navne && !empty.navn,
    empty,
  );
  check(
    `${tag}: server holds no names for the key`,
    (await serverOwns(third.page, code)).length === 0,
  );
  await noProblems(check, `${tag}: third browser problems`, third);
  await third.close();
};

const releasedName = async (browser, device, stub, tag) => {
  let text;
  const fourth = await openCard(browser, BASE, device, stub);
  await openOver(fourth.page);
  text = await save(fourth.page, 'Pia');
  check(`${tag}: a released name can be taken`, text.startsWith('Gemt. Navnet er dit.'), text);
  const single = (await store(fourth.page)).kode;
  await fourth.close();

  const fifth = await openCard(browser, BASE, device, stub);
  await openOver(fifth.page);
  text = await save(fifth.page, 'Bodil');
  const ownKey = (await store(fifth.page)).kode;
  check(`${tag}: the fifth browser has a name of its own`, /^Gemt/.test(text) && ownKey !== single);
  await closeOver(fifth.page);
  await openOver(fifth.page);
  await fifth.page.click('.nm-har summary');
  await fifth.page.fill('#nm-kode', single);
  await fifth.page.click('.nm-hent');
  await fifth.page.waitForFunction(() => !document.querySelector('.nm-hent').disabled);
  const one = await fifth.page.textContent('.nm-fund');
  check(`${tag}: recovery of one name says navn`, one === 'Du har fået 1 navn tilbage.', one);
  const both = await store(fifth.page);
  check(
    `${tag}: the own name is kept beside the recovered one`,
    both.kode === single && both.navne === '["Pia","Bodil"]',
    both,
  );
  check(
    `${tag}: the server holds both names under the typed code`,
    (await fifth.page.inputValue('.nm')) === 'Pia' &&
      (await serverOwns(fifth.page, single)).join('|') === 'Pia|Bodil' &&
      (await serverOwns(fifth.page, ownKey)).length === 0,
  );
  text = await save(fifth.page, 'Bodil');
  check(`${tag}: the own name still saves after the recovery`, /^Gemt/.test(text), text);
  await fifth.close();
};

const scenario = async (browser, device, tag) => {
  const stub = makeStub();
  stub.legacy.add(stub.fold('ABC'));
  const first = await openCard(browser, BASE, device, stub, { store: { 'bmo-navn': 'ABC' } });
  const code = await firstSave(first.page, tag, stub);
  await takenName(browser, device, stub, tag);
  await ownNames(first.page, tag, code);
  await recovery(browser, device, stub, tag, code);
  await releasedName(browser, device, stub, tag);
  await noProblems(check, `${tag}: problems`, first);
  await first.close();
};

const SIZES = [
  ['desk', { viewport: { width: 1440, height: 900 } }],
  ['390', { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }],
  ['320', { ...devices['iPhone 13'], viewport: { width: 320, height: 640 } }],
];

fs.mkdirSync(SHOTS, { recursive: true });
for (const [name, engine] of [
  ['chromium', chromium],
  ['webkit', webkit],
]) {
  const browser = await engine.launch();
  for (const [size, device] of SIZES) {
    await scenario(browser, device, `${name}-${size}`);
  }
  await browser.close();
}
finish();
