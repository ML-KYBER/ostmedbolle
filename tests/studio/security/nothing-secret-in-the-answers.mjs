import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { b64u, check, greens, rowMap, shared, webkitPass } from './common.mjs';

async function theBackupIsWatched() {
  check(
    'api: the reply holds no path, key file or hash',
    !shared.stats.includes(shared.site.data) &&
      !/master|noegler|backup\//.test(shared.stats) &&
      !/[0-9a-f]{32}/.test(shared.stats),
    shared.stats.slice(0, 200),
  );

  await webkitPass(`http://localhost:${shared.port}`, shared.A, 5);

  const files = fs
    .readdirSync(path.join(shared.site.data, 'backup'))
    .filter(name => name.endsWith('.bmo'));
  const backupPath = path.join(shared.site.data, 'backup', files[0]);
  const old = new Date(Date.now() - 9 * 86400 * 1000);
  fs.utimesSync(backupPath, old, old);
  const stale = rowMap(await shared.api.get('sikkerhed', shared.A)).backup;
  check(
    'api: backup turns red when the newest is 9 days old',
    stale?.ok === false && /9 dage/.test(stale.stat),
    stale?.stat,
  );
  const young = new Date(Date.now() - 7 * 86400 * 1000);
  fs.utimesSync(backupPath, young, young);
  check(
    'api: backup is green at 7 days',
    rowMap(await shared.api.get('sikkerhed', shared.A)).backup?.ok === true,
  );
  const truncated = fs.readFileSync(backupPath);
  fs.writeFileSync(backupPath, 'x'.repeat(2000));
  const junk = rowMap(await shared.api.get('sikkerhed', shared.A)).backup;
  check('api: a file that is not a backup is red', junk?.ok === false, junk?.stat);
  fs.writeFileSync(backupPath, truncated);
  check(
    'api: the real backup is green again',
    rowMap(await shared.api.get('sikkerhed', shared.A)).backup?.ok === true,
  );

  shared.original = shared.site.sql('SELECT art FROM logbog WHERE nr = 1');
}

async function theLogbookIsWatched() {
  check(
    'api: the first line is the import',
    shared.original[0]?.art === 'import',
    JSON.stringify(shared.original),
  );
  shared.site.php(
    'tx(fn () => db_run("UPDATE logbog SET art = ? WHERE nr = ?", ["vis", 1])); echo 1;',
  );
  const broken = await shared.api.get('sikkerhed', shared.A);
  check(
    'api: a changed Logbog line turns logbog red',
    rowMap(broken).logbog?.ok === false && /brudt ved linje 1/.test(rowMap(broken).logbog.stat),
    rowMap(broken).logbog?.stat,
  );
  check('api: the count follows (five green)', greens(broken) === 5, greens(broken));
  const brokenLog = await shared.api.get('logbog', shared.A);
  check('api: the logbog route says the chain is not whole', brokenLog.json?.hel === false);
  shared.site.php(
    'tx(fn () => db_run("UPDATE logbog SET art = ? WHERE nr = ?", [$argv[1], 1])); echo 1;',
    [shared.original[0]?.art ?? 'import'],
  );
  check(
    'api: logbog is green again when the line is put back',
    rowMap(await shared.api.get('sikkerhed', shared.A)).logbog?.ok === true,
  );
}

async function thePublishedFileIsWatched() {
  const goodText = shared.site.read();
  const change = patch => {
    const copy = JSON.parse(goodText);
    patch(copy);
    fs.writeFileSync(shared.site.file(), JSON.stringify(copy));
  };
  change(file => {
    file.blade[0] = file.blade[0].replace('"navn":"', '"navn":"X');
  });
  const leaf = rowMap(await shared.api.get('sikkerhed', shared.A)).udgivelser;
  check(
    'api: a changed leaf turns udgivelser red',
    leaf?.ok === false && /passer ikke til deres fingeraftryk/.test(leaf.stat),
    leaf?.stat,
  );
  change(file => {
    file.sig.ed25519 = b64u(crypto.randomBytes(64));
  });
  const edBad = rowMap(await shared.api.get('sikkerhed', shared.A)).udgivelser;
  check(
    'api: a changed Ed25519 signature is red',
    edBad?.ok === false && /Ed25519/.test(edBad.stat),
    edBad?.stat,
  );
  change(file => {
    file.sig.mldsa87 = b64u(crypto.randomBytes(4627));
  });
  const mlBad = rowMap(await shared.api.get('sikkerhed', shared.A)).udgivelser;
  check(
    'api: a changed ML-DSA-87 signature is red',
    mlBad?.ok === false && /ML-DSA-87/.test(mlBad.stat),
    mlBad?.stat,
  );
  change(file => {
    file.rod = '0'.repeat(64);
  });
  check(
    'api: a changed root is red',
    rowMap(await shared.api.get('sikkerhed', shared.A)).udgivelser?.ok === false,
  );
  fs.rmSync(shared.site.file());
  const gone = rowMap(await shared.api.get('sikkerhed', shared.A)).udgivelser;
  check(
    'api: a missing file after a publish is red',
    gone?.ok === false && /mangler/.test(gone.stat),
    gone?.stat,
  );
  fs.writeFileSync(shared.site.file(), goodText, { mode: 0o600 });
  const healed = await shared.api.get('sikkerhed', shared.A);
  check(
    'api: the file put back is green and the count is six',
    rowMap(healed).udgivelser?.ok === true && greens(healed) === 6,
    greens(healed),
  );

  shared.signedHead = shared.site.sql('SELECT log FROM udgivelse WHERE nr = 1')[0]?.log;
  shared.site.php(
    'tx(fn () => db_run("UPDATE udgivelse SET log = ? WHERE nr = 1", [str_repeat("1", 64)])); echo 1;',
  );
}

async function theSignedHeadIsWatched() {
  const headBad = await shared.api.get('sikkerhed', shared.A);
  const headText = /Logbogen passer ikke med det, udgivelse 1 har underskrevet/;
  check(
    'api: a signed Logbog head that no longer matches turns udgivelser red with its text',
    rowMap(headBad).udgivelser?.ok === false && headText.test(rowMap(headBad).udgivelser.stat),
    rowMap(headBad).udgivelser?.stat,
  );
  check(
    'api: the same cause turns logbog red with its text',
    rowMap(headBad).logbog?.ok === false && headText.test(rowMap(headBad).logbog.stat),
    rowMap(headBad).logbog?.stat,
  );
  check('api: the count follows (four green)', greens(headBad) === 4, greens(headBad));
  shared.site.php(
    'tx(fn () => db_run("UPDATE udgivelse SET log = ? WHERE nr = 1", [$argv[1]])); echo 1;',
    [shared.signedHead],
  );
  check(
    'api: the head put back is green and the count is six',
    greens(await shared.api.get('sikkerhed', shared.A)) === 6,
  );

  shared.site.php(
    'tx(fn () => log_append("noegle", $argv[1], ["hold" => 1, "passkey" => "abc", "navn" => "Jens", "enhed" => "iPhone", "retur" => true])); tx(fn () => log_append("noegle", $argv[1], ["passkey" => "abc", "aftryk" => "0123456789abcdef"])); for ($n = 0; $n < 62; $n++) { tx(fn () => log_append("afvist", $argv[1], ["grund" => "ukendt"])); } echo 1;',
    [shared.who.medlem],
  );
  shared.keyLines =
    (await shared.api.get('logbog&antal=100&art=noegle', shared.A)).json?.linjer ?? [];
}

async function theLinesNameNoIds() {
  const handBack = shared.keyLines.find(line => line.tekst?.retur === true);
  const deviceKey = shared.keyLines.find(line => line.tekst?.aftryk !== undefined);
  check(
    'api: a hand-back line carries retur, navn and enhed and no passkey id',
    handBack?.tekst.navn === 'Jens' &&
      handBack.tekst.enhed === 'iPhone' &&
      !('passkey' in handBack.tekst),
    JSON.stringify(handBack),
  );
  check(
    'api: a device key line carries the 16 hex fingerprint, the member and no passkey id',
    deviceKey?.tekst.aftryk === '0123456789abcdef' &&
      deviceKey.navn === 'Test A' &&
      !('passkey' in deviceKey.tekst),
    JSON.stringify(deviceKey),
  );
  const refusals =
    (await shared.api.get('logbog&antal=100&art=afvist', shared.A)).json?.linjer ?? [];
  const memberCeiling = refusals.find(
    line => line.tekst?.grund === 'loft' && line.navn === 'Test A',
  );
  check(
    'api: the ceiling line of a member carries the member',
    memberCeiling?.tekst.loft === 60,
    JSON.stringify(memberCeiling),
  );

  shared.site.php(
    'for ($n = 0; $n < 64; $n++) { tx(fn () => log_append("afvist", null, ["grund" => "ukendt", "passkey" => "abc", "aendring" => "x"])); } echo 1;',
  );
  shared.page1 = await shared.api.get('logbog&antal=5', shared.A);
  shared.lines = shared.page1.json?.linjer ?? [];
  check(
    'api: logbog gives 5 lines, newest first',
    shared.lines.length === 5 &&
      shared.lines.every((line, index) => index === 0 || shared.lines[index - 1].nr > line.nr),
    shared.page1.text.slice(0, 200),
  );
}

export async function apiTellsNoSecrets() {
  await theBackupIsWatched();
  await theLogbookIsWatched();
  await thePublishedFileIsWatched();
  await theSignedHeadIsWatched();
  await theLinesNameNoIds();
}

export async function apiShowsTheLog() {
  check(
    'api: a line has nr, tid, navn, art, tekst and a 12 hex chain code',
    shared.lines.every(
      line =>
        Number.isInteger(line.nr) &&
        Number.isInteger(line.tid) &&
        /^[0-9a-f]{12}$/.test(line.kaede) &&
        typeof line.art === 'string',
    ),
  );
  check(
    'api: the 61st refusal line is the ceiling line',
    shared.lines[0]?.tekst?.grund === 'loft' && shared.lines[0].tekst.loft === 60,
    JSON.stringify(shared.lines[0]),
  );
  check(
    'api: logbog tekst never holds ids, only display fields',
    !shared.page1.text.includes('"passkey"') &&
      !shared.page1.text.includes('"aendring"') &&
      !shared.page1.text.includes('"raekke"'),
  );
  const second = await shared.api.get(`logbog&antal=5&foer=${shared.lines[4].nr}`, shared.A);
  check(
    'api: foer pages further back with no overlap',
    second.json?.linjer.length === 5 && second.json.linjer[0].nr < shared.lines[4].nr,
    second.text.slice(0, 160),
  );
  const onlyBackup = await shared.api.get('logbog&antal=100&art=backup', shared.A);
  check(
    'api: art filters by kind',
    onlyBackup.json?.linjer.length >= 2 &&
      onlyBackup.json.linjer.every(line => line.art === 'backup'),
    onlyBackup.text.slice(0, 200),
  );
  const kinds = await shared.api.get('logbog&antal=100&art=ind,udgiv', shared.A);
  check(
    'api: art takes several kinds',
    kinds.json?.linjer.every(line => ['ind', 'udgiv'].includes(line.art)) &&
      kinds.json.linjer.some(line => line.art === 'udgiv'),
  );
  const names = (await shared.api.get('logbog&antal=100&art=udgiv', shared.A)).json?.linjer.map(
    line => line.navn,
  );
  check(
    'api: the member name comes through, null for system lines',
    names?.[0] === 'Test A',
    JSON.stringify(names),
  );
  const big = await shared.api.get('logbog&antal=100', shared.A);
  check(
    'api: a page of 100 holds every line here',
    big.json?.linjer.length > 60 && big.json.hel === true,
    big.json?.linjer.length,
  );
  check(
    'api: the data row still opens everything after all that',
    rowMap(await shared.api.get('sikkerhed', shared.A)).data?.ok === true,
  );
}
