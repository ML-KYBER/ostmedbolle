import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { emptyFolder } from '../../support/server.mjs';
import { check, driver, php, site } from './common.mjs';

const run = (op, extra, folder = emptyFolder(`studio-core-${op}`)) =>
  driver(folder, op, extra, { BMO_DATA: folder });

/** The key can only be lost on purpose, and then the team gets a new one with the next number. */
function theLastDeviceWithTheKey() {
  const out = run('hold-sidste');
  check('last: the first device makes key 1', out.first === 1, out);
  check('last: nobody makes another while it is in use', out.second === 'optaget', out.second);
  check('last: with two devices neither is the last', out.twoHaveIt === false);
  check('last: a key handed back is no key', out.numberAfterReturn === null, out);
  check('last: the only device is seen', out.lastDevice === true, out.lastDevice);
  check('last: and so is its member', out.lastMember === true, out.lastMember);
  check('last: a device without the key is not', out.notTheLast === false, out.notTheLast);
  const isKnown = out.handedBackAndRemoved === true && out.exposed === true;
  check('last: whoever handed the key back has still had it', isKnown, out);
  check('last: the key is there until the last one goes', !out.lostBefore && out.lost === true);
  check('last: the next device makes key 2', out.next === 2, out.next);
  check('last: and the one after waits for it', out.afterNext === 'optaget', out.afterNext);
  check('last: the key is there again', out.lostAfter === false);
}

function theCommandsAskFirst() {
  const folder = emptyFolder('studio-core-fjern');
  driver(folder, 'hold-aeldre');
  const command = (...args) =>
    php(path.join(site, 'app/studio_admin.php'), args, {
      STUDIO_MODE: 'test',
      STUDIO_DATA: folder,
    });
  const members = () => command('medlemmer').stdout;
  const id = /^ {2}([0-9a-f]{16}) /m.exec(members())?.[1];
  for (const args of [
    ['fjern', 'Test A'],
    ['fjern-passkey', id],
  ]) {
    const { status, stdout } = command(...args);
    const isKept = status === 1 && stdout.includes('--alligevel') && members().includes(id);
    check(`${args[0]}: refuses to take the last key away`, isKept, stdout);
  }
  const { status, stdout } = command('fjern', 'Test A', '--alligevel');
  const isDone = status === 0 && stdout.includes('laver en ny');
  check('fjern: does it when it is told twice, and says what happens next', isDone, stdout);
}

function anOlderKeyIsSeen() {
  const { good, older, logged } = run('hold-aeldre');
  check('older: the right key is green', good?.ok === true, good);
  check('older: it says that only this device has the key', /Kun denne enhed/.test(good?.stat));
  check('older: the logbook knows the highest number', logged === 2, logged);
  const isRed = older?.ok === false && /version 1, men logbogen har version 2/.test(older.stat);
  check('older: a key behind the logbook is red', isRed, older);
}

/** The check before the write can be old when the write comes. */
function aKeyChangedInTheMeantime() {
  const out = run('hold-skiftet-imens');
  check('meanwhile: no draft under another key', out.oldDraft === 'laast', out);
  check('meanwhile: a draft under the key in use', out.draft === 1, out);
  check('meanwhile: no day of statistics under another key', out.oldDay === 'laast', out);
  check('meanwhile: a day under the key in use', out.day === null && 'day' in out, out);
}

function theKeyOnTheSite() {
  const ed = randomBytes(32).toString('base64url');
  const other = randomBytes(32).toString('base64url');
  const root = 'a'.repeat(64);
  const file = path.join(site, 'public_html/assets/js/places/publication.js');
  const folder = emptyFolder('studio-core-kort');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const knows = (nr, keys) => {
    fs.writeFileSync(file, `export const TEAM_KEYS = ${keys};\n`);
    return run('kort-kender', { nr, ed }, folder);
  };
  check('site: a key in the code is known', knows(2, `{ 1: ['x', 'y'], 2: '${ed}' }`) === true);
  check('site: over two lines as well', knows(2, `{\n  1: 'x',\n  2:\n    "${ed}",\n}`) === true);
  const forOneList = knows(1, `{ 1: ['${ed}', '${root}'], 2: '${other}' }`);
  check('site: a key for one old list does not count for the next', forOneList === false);
  check('site: nor does the key of another number', knows(1, `{ 11: '${ed}' }`) === false);
  fs.rmSync(path.join(site, 'public_html'), { recursive: true });
  const alone = run('kort-kender', { nr: 1, ed }, folder);
  check('site: without a site beside it nothing is asked', alone === true, alone);
}

function theRootOfAnEdition() {
  const { good, forged, tableChanged } = run('rod-passer');
  check('root: the right one fits', good === true, good);
  check('root: another one does not', forged === false, forged);
  check('root: not even with the table changed too', tableChanged === false, tableChanged);
}

export function theTeamsKey() {
  theLastDeviceWithTheKey();
  theCommandsAskFirst();
  anOlderKeyIsSeen();
  aKeyChangedInTheMeantime();
  theKeyOnTheSite();
  theRootOfAnEdition();
}
