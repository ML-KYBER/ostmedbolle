import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../support/paths.mjs';
import { studioCopy } from '../support/studio/server.mjs';
import { createStudioSuite } from '../support/studio/suite.mjs';
import { emptyFolder } from '../support/server.mjs';

const { check, finish } = createStudioSuite();

const tools = path.join(ROOT, 'studio');
const keyTool = path.join(tools, 'backup-key.mjs');
const openTool = path.join(tools, 'backup-open.mjs');
const PHRASE = 'en lang test-frase til backuppen';
const BACKUP_NAME = /^studio-\d{4}-\d{2}-\d{2}(-\d+)?\.bmo$/;
const site = studioCopy();
const data = emptyFolder('studio-backup-data');
const home = emptyFolder('studio-backup-home');

const env = (dir = data) => ({
  ...process.env,
  BMO_BACKUP_PASSPHRASE: PHRASE,
  STUDIO_MODE: 'test',
  STUDIO_DATA: dir,
  STUDIO_NODE: process.execPath,
  STUDIO_APP: path.join(site, 'app'),
});

function run(command, args, dir) {
  const result = spawnSync(command, args, { env: env(dir), encoding: 'utf8', timeout: 60000 });
  return { code: result.status, out: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

const cli = (...args) => run('php', [path.join(site, 'app/studio_admin.php'), ...args]);
const cliIn = (dir, ...args) => run('php', [path.join(site, 'app/studio_admin.php'), ...args], dir);

const phpIn = (dir, code) =>
  run('php', ['-r', `require getenv('STUDIO_APP') . '/start.php'; ${code}`], dir);

/** Fills a table, empties it again and says how many pages that left free. */
const DELETED = `
tx(static function (): void {
    for ($n = 0; $n < 500; $n++) {
        db_run('INSERT INTO forsoeg (n, vindue, antal) VALUES (?, 1, 1)', [hash('sha256', "$n")]);
    }
    db_run('DELETE FROM forsoeg');
});
echo db_int('PRAGMA freelist_count');`;

const tool = (file, ...args) => run(process.execPath, [file, ...args]);
const mode = file => fs.statSync(file).mode & 0o777;

const backups = () =>
  fs.existsSync(path.join(data, 'backup'))
    ? fs
        .readdirSync(path.join(data, 'backup'))
        .filter(name => !name.startsWith('._'))
        .sort()
    : [];

function allFiles(dir) {
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...allFiles(full));
    else if (entry.isFile()) found.push(full);
  }
  return found;
}

function opens(file, label, keyFile) {
  const out = path.join(home, `aaben-${label}`);
  const result = tool(openTool, file, keyFile, out);
  return { ...result, out };
}

function chunks(file) {
  const bytes = fs.readFileSync(file);
  let at = 5 + 1 + bytes[5] + 1661 + 24;
  const list = [];
  while (at < bytes.length) {
    const size = bytes.readUInt32BE(at);
    list.push({ at, end: at + 4 + size });
    at += 4 + size;
  }
  return { bytes, list, adEnd: 5 + 1 + bytes[5] + 1661 + 24 };
}

function variants(file) {
  const { bytes, list, adEnd } = chunks(file);
  const nameEnd = 6 + bytes[5];
  const flip = at => {
    const copy = Buffer.from(bytes);
    copy[at] ^= 1;
    return copy;
  };
  return [
    ['magic', flip(0)],
    ['name length', flip(5)],
    ['name', flip(6)],
    ['ephemeral key', flip(nameEnd + 10)],
    ['ML-KEM ciphertext', flip(nameEnd + 600)],
    ['wrap iv', flip(nameEnd + 1605)],
    ['wrapped key', flip(nameEnd + 1620)],
    ['wrap tag', flip(nameEnd + 1660)],
    ['stream header', flip(adEnd - 3)],
    ['chunk length', flip(adEnd + 3)],
    ['first chunk', flip(adEnd + 200)],
    ['middle', flip(Math.floor(bytes.length / 2))],
    ['last byte', flip(bytes.length - 1)],
    ['last chunk dropped', bytes.subarray(0, list.at(-1).at)],
    ['cut short', bytes.subarray(0, bytes.length - 10)],
    ['bytes added', Buffer.concat([bytes, Buffer.from([0, 0, 0, 0])])],
    [
      'chunks swapped',
      list.length > 2
        ? Buffer.concat([
            bytes.subarray(0, list[0].at),
            bytes.subarray(list[1].at, list[1].end),
            bytes.subarray(list[0].at, list[0].end),
            bytes.subarray(list[1].end),
          ])
        : flip(adEnd + 4),
    ],
  ];
}

function privateBundle(value) {
  if (value.v !== 2) return Buffer.from(value.privat, 'base64url');
  const sealed = Buffer.from(value.privat, 'base64url');
  const key = crypto.scryptSync(PHRASE, Buffer.from(value.scrypt.salt, 'base64url'), 32, {
    N: value.scrypt.N,
    r: value.scrypt.r,
    p: value.scrypt.p,
    maxmem: 268435456,
  });
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(value.iv, 'base64url'));
  decipher.setAAD(Buffer.from(`bmo-studio/v1/backup-noegle|${value.x}|${value.k}`));
  decipher.setAuthTag(sealed.subarray(96));
  return Buffer.concat([decipher.update(sealed.subarray(0, 96)), decipher.final()]);
}

function secretForms(keyFile) {
  const value = JSON.parse(fs.readFileSync(keyFile, 'utf8'));
  const bundle = privateBundle(value);
  const forms = [];
  for (const part of [bundle, bundle.subarray(0, 32), bundle.subarray(32)]) {
    forms.push(part, Buffer.from(part.toString('hex')), Buffer.from(part.toString('base64url')));
    forms.push(Buffer.from(part.toString('base64').replace(/=+$/, '')));
  }
  return forms;
}

try {
  const none = cli('backup');
  check(
    'backup without a key says so and exits 1',
    none.code === 1 && /ingen backupnøgle/i.test(none.out),
    none.out,
  );
  check('no backup folder without a key', !fs.existsSync(path.join(data, 'backup')));

  run('php', [path.join(ROOT, 'tests/support/studio/session.php'), 'Test A']);
  fs.writeFileSync(path.join(data, 'udgivet.json'), '{"v":1,"nr":1,"blade":["Test A"]}');

  const inside = path.join(
    ROOT,
    '.tmp',
    `studio-backup-test-${crypto.randomBytes(4).toString('hex')}`,
  );
  const refusedInside = tool(keyTool, inside);
  check(
    'backup-key refuses a folder inside the project',
    refusedInside.code !== 0 && !fs.existsSync(inside),
    refusedInside.out,
  );
  fs.symlinkSync(path.join(ROOT, '.tmp'), path.join(home, 'genvej'));
  const viaLink = path.join(home, 'genvej', path.basename(inside));
  const refusedLink = tool(keyTool, viaLink);
  check(
    'backup-key refuses the project through a link',
    refusedLink.code !== 0 && !fs.existsSync(inside),
    refusedLink.out,
  );

  const keyDir = path.join(home, 'noegle');
  const keyFile = path.join(keyDir, 'studio-backup.key');
  const made = tool(keyTool, keyDir);
  const print = /Fingeraftryk: ([0-9a-f ]{19})/.exec(made.out)?.[1];
  check(
    'backup-key makes the pair at home',
    made.code === 0 && fs.existsSync(keyFile) && Boolean(print),
    made.out,
  );
  check(
    'the private key file is 600 in a 700 folder',
    mode(keyFile) === 0o600 && mode(keyDir) === 0o700,
  );
  const before = fs.readFileSync(keyFile);
  const twice = tool(keyTool, keyDir);
  check(
    'backup-key never overwrites a key',
    twice.code !== 0 && fs.readFileSync(keyFile).equals(before),
    twice.out,
  );
  const pair = JSON.parse(fs.readFileSync(keyFile, 'utf8'));
  const keyText = fs.readFileSync(keyFile);
  const plainInKey = secretForms(keyFile).filter(form => keyText.includes(form));
  check(
    'the key file holds the private half only under the passphrase (scrypt, AES-256-GCM)',
    pair.v === 2 && pair.scrypt?.N === 131072 && plainInKey.length === 0,
    `v ${pair.v}, ${plainInKey.length} plain forms`,
  );
  const shortDir = path.join(home, 'kort-frase');
  const short = spawnSync(process.execPath, [keyTool, shortDir], {
    env: { ...process.env, BMO_BACKUP_PASSPHRASE: 'kort' },
    encoding: 'utf8',
  });
  check(
    'backup-key refuses a short passphrase and makes no file',
    short.status !== 0 && !fs.existsSync(path.join(shortDir, 'studio-backup.key')),
    short.stderr,
  );
  const quietEnv = { ...process.env };
  delete quietEnv.BMO_BACKUP_PASSPHRASE;
  const noTerminalDir = path.join(home, 'uden-terminal');
  const noTerminal = spawnSync(process.execPath, [keyTool, noTerminalDir], {
    env: quietEnv,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  check(
    'backup-key without a terminal or the variable asks nothing and makes no file',
    noTerminal.status !== 0 && !fs.existsSync(path.join(noTerminalDir, 'studio-backup.key')),
    noTerminal.stderr,
  );

  check('backup noegle with one argument is refused', cli('backup', 'noegle', pair.x).code === 2);
  check(
    'backup noegle with a short key is refused',
    cli('backup', 'noegle', pair.x, pair.x).code === 2,
  );
  const stored = cli('backup', 'noegle', pair.x, pair.k);
  check(
    'backup noegle stores the public key and shows the same fingerprint',
    stored.code === 0 && stored.out.includes(print),
    stored.out,
  );
  const shown = cli('backup', 'vis');
  check(
    'backup vis shows the key and no backups yet',
    shown.code === 0 && shown.out.includes(print) && /Ingen backups endnu/.test(shown.out),
    shown.out,
  );

  const room = phpIn(data, DELETED);
  check('deleted rows leave free pages behind', Number(room.out) > 0, room.out);
  const first = cli('backup');
  const [firstName] = backups();
  const firstFile = path.join(data, 'backup', firstName ?? 'mangler');
  check(
    'backup makes one sealed file',
    first.code === 0 && backups().length === 1 && BACKUP_NAME.test(firstName),
    `${first.out} ${backups()}`,
  );
  check(
    'the backup is 600 in a 700 folder',
    mode(firstFile) === 0o600 && mode(path.join(data, 'backup')) === 0o700,
  );
  check(
    'the plain database copy is gone',
    backups().every(name => BACKUP_NAME.test(name)),
    backups().join(),
  );

  const wrongOut = path.join(home, 'aaben-forkert');
  const wrongPhrase = spawnSync(process.execPath, [openTool, firstFile, keyFile, wrongOut], {
    env: { ...process.env, BMO_BACKUP_PASSPHRASE: 'en helt anden frase end den rigtige' },
    encoding: 'utf8',
  });
  check(
    'backup-open refuses a wrong passphrase and writes nothing',
    wrongPhrase.status !== 0 &&
      /Adgangsfrasen passer ikke/.test(wrongPhrase.stderr) &&
      !fs.existsSync(wrongOut),
    wrongPhrase.stderr,
  );
  const opened = opens(firstFile, 'en', keyFile);
  check('backup-open opens it with the private key', opened.code === 0, opened.out);
  const names = fs.existsSync(opened.out)
    ? allFiles(opened.out)
        .map(file => path.relative(opened.out, file))
        .sort()
    : [];
  check(
    'it holds the database, the key file, udgivet.json and the list',
    names.join() === 'manifest.json,noegler/master-1.key,studio.sqlite,udgivet.json',
    names.join(),
  );
  const same = name =>
    fs.existsSync(path.join(opened.out, name)) &&
    fs.readFileSync(path.join(opened.out, name)).equals(fs.readFileSync(path.join(data, name)));
  check(
    'the key file and udgivet.json are the same bytes',
    same('noegler/master-1.key') && same('udgivet.json'),
  );
  const member = phpIn(
    opened.out,
    "$r = db_run('SELECT id, navn FROM medlem')->fetch(); echo open_sealed('medlem', 'navn', $r['id'], $r['navn']);",
  );
  check(
    'the copied database opens with the key it carries',
    member.code === 0 && member.out === 'Test A',
    member.out,
  );
  const whole = cliIn(opened.out, 'logbog', 'tjek');
  check('the Logbog in the copy is whole', whole.code === 0, whole.out);
  const manifest = JSON.parse(fs.readFileSync(path.join(opened.out, 'manifest.json'), 'utf8'));
  const head = phpIn(opened.out, 'echo log_head();');
  check(
    'the list carries the Logbog head of the copy',
    manifest.logbog?.nr === 1 && manifest.logbog.kaede === head.out && manifest.fil === firstName,
    JSON.stringify(manifest.logbog),
  );
  const journal = phpIn(opened.out, "echo db()->query('PRAGMA journal_mode')->fetchColumn();");
  check('the copy is ready to use as a data folder', journal.out === 'wal', journal.out);
  const left = phpIn(opened.out, "echo db_int('PRAGMA freelist_count');");
  check('the pages of the deleted rows are not in the copy', left.out === '0', left.out);

  for (const [index, [label, bytes]] of variants(firstFile).entries()) {
    const file = path.join(home, `aendret-${index}.bmo`);
    fs.writeFileSync(file, bytes);
    const result = opens(file, `aendret-${index}`, keyFile);
    check(
      `a changed backup fails: ${label}`,
      result.code !== 0 && !fs.existsSync(result.out),
      result.out,
    );
  }

  const otherDir = path.join(home, 'anden');
  tool(keyTool, otherDir);
  const wrongKey = opens(firstFile, 'forkert', path.join(otherDir, 'studio-backup.key'));
  check(
    'another private key does not open it',
    wrongKey.code !== 0 && !fs.existsSync(wrongKey.out),
    wrongKey.out,
  );
  const renamed = path.join(home, 'omdoebt.bmo');
  fs.copyFileSync(firstFile, renamed);
  check('a renamed backup still opens', opens(renamed, 'omdoebt', keyFile).code === 0);
  const projectOut = path.join(
    ROOT,
    '.tmp',
    `studio-backup-test-${crypto.randomBytes(4).toString('hex')}`,
  );
  const insideOut = tool(openTool, firstFile, keyFile, projectOut);
  check(
    'backup-open refuses a folder inside the project',
    insideOut.code !== 0 && !fs.existsSync(projectOut),
    insideOut.out,
  );
  const busy = tool(openTool, firstFile, keyFile, opened.out);
  check('backup-open refuses a folder that is not empty', busy.code !== 0, busy.out);

  const second = cli('backup');
  check(
    'a second backup the same day gets its own name',
    second.code === 0 && backups().length === 2 && backups().some(name => /-2\.bmo$/.test(name)),
    backups().join(),
  );

  const rotated = cli('noegler', 'roter');
  check('noegler roter runs', rotated.code === 0, rotated.out);
  cli('backup');
  const third = backups().find(name => /-3\.bmo$/.test(name));
  const afterRotation = opens(path.join(data, 'backup', third ?? 'mangler'), 'roteret', keyFile);
  const rotatedFiles = fs.existsSync(afterRotation.out)
    ? allFiles(afterRotation.out)
        .map(file => path.relative(afterRotation.out, file))
        .sort()
    : [];
  check(
    'a backup after a rotation carries the new key only',
    afterRotation.code === 0 &&
      rotatedFiles.includes('noegler/master-2.key') &&
      !rotatedFiles.includes('noegler/master-1.key'),
    rotatedFiles.join(),
  );
  const rotatedMember = phpIn(
    afterRotation.out,
    "$r = db_run('SELECT id, navn FROM medlem')->fetch(); echo open_sealed('medlem', 'navn', $r['id'], $r['navn']);",
  );
  check(
    'the copy after the rotation opens with the key it carries',
    rotatedMember.out === 'Test A',
    rotatedMember.out,
  );
  const oldAgain = opens(firstFile, 'gammel', keyFile);
  const oldMember = phpIn(
    oldAgain.out,
    "$r = db_run('SELECT id, navn FROM medlem')->fetch(); echo open_sealed('medlem', 'navn', $r['id'], $r['navn']);",
  );
  check(
    'the backup from before the rotation still opens with its own key',
    oldAgain.code === 0 && oldMember.out === 'Test A',
    oldMember.out,
  );

  const deleted = cli('noegler', 'slet', '1');
  const afterDelete = opens(firstFile, 'slettet', keyFile);
  const keptMember = phpIn(
    afterDelete.out,
    "$r = db_run('SELECT id, navn FROM medlem')->fetch(); echo open_sealed('medlem', 'navn', $r['id'], $r['navn']);",
  );
  check(
    'the backup from before the rotation still opens after the retired key is deleted',
    deleted.code === 0 &&
      !fs.existsSync(path.join(data, 'noegler/udgaaet/master-1.key')) &&
      afterDelete.code === 0 &&
      keptMember.out === 'Test A',
    `${deleted.out} ${keptMember.out}`,
  );

  const lines = cli('logbog', 'vis', '20');
  check(
    'each backup is a line in the Logbog',
    (lines.out.match(/backup .*"fil":"studio-/g) ?? []).length === 3,
    lines.out,
  );
  check('the live Logbog is whole', cli('logbog', 'tjek').code === 0);

  const forms = secretForms(keyFile);
  const leaks = allFiles(data).filter(file => {
    const bytes = fs.readFileSync(file);
    return forms.some(form => bytes.includes(form));
  });
  check(
    'the data folder holds no private half',
    leaks.length === 0 && allFiles(data).length > 3,
    leaks.join(),
  );
  check(
    'no key file name in the data folder',
    !allFiles(data).some(file => file.endsWith('.key') && !/master-\d+\.key$/.test(file)),
  );

  const forgedSite = path.join(home, 'forfalsket');
  fs.cpSync(path.join(site, 'app'), path.join(forgedSite, 'app'), { recursive: true });
  const forgedBackup = path.join(forgedSite, 'app/backup.php');
  const honest = fs.readFileSync(forgedBackup, 'utf8');
  for (const field of ['kaede', 'aaben']) {
    const forgedData = fs.mkdtempSync(path.join(os.tmpdir(), `studio-backup-forged-${field}-`));
    try {
      cliIn(forgedData, 'backup', 'noegle', pair.x, pair.k);
      const forged = honest.replace(
        "'logbog' => $head,",
        `'logbog' => ['${field}' => str_repeat('f', 64)] + $head,`,
      );
      fs.writeFileSync(forgedBackup, forged);
      const made = run(
        'php',
        [path.join(forgedSite, 'app/studio_admin.php'), 'backup'],
        forgedData,
      );
      const [forgedName] = fs
        .readdirSync(path.join(forgedData, 'backup'))
        .filter(name => BACKUP_NAME.test(name));
      const forgedOpen = tool(
        openTool,
        path.join(forgedData, 'backup', forgedName ?? 'mangler'),
        keyFile,
        path.join(home, `aaben-forfalsket-${field}`),
      );
      check(
        `backup-open refuses a backup whose manifest ${field} differs from the database copy`,
        forged !== honest &&
          made.code === 0 &&
          forgedOpen.code !== 0 &&
          /Logbogen i databasen passer ikke/.test(forgedOpen.out),
        `${made.out} ${forgedOpen.out}`,
      );
    } finally {
      fs.rmSync(forgedData, { recursive: true, force: true });
    }
  }
} catch (error) {
  check('no exception', false, error?.stack ?? error);
}

finish();
