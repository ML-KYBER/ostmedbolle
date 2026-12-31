import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  admin,
  brief,
  check,
  data,
  finishPublish,
  get,
  iso,
  leafHash,
  merkle,
  ml,
  phpRaw,
  phpRun,
  post,
  publish,
  refused,
  shared,
  sql,
} from './common.mjs';

export async function changedSealedValues() {
  const swap = () =>
    phpRun(
      "$a = db_run('SELECT navn FROM sted WHERE id = ?', [$argv[1]])->fetchColumn(); $b = db_run('SELECT navn FROM sted WHERE id = ?', [$argv[2]])->fetchColumn(); db_run('UPDATE sted SET navn = ? WHERE id = ?', [$b, $argv[1]]); db_run('UPDATE sted SET navn = ? WHERE id = ?', [$a, $argv[2]]); echo '1';",
      [shared.x, shared.y],
    );
  check('seal: two sealed names exist', shared.blobs.length === 2, shared.blobs.length);
  swap();
  const swappedRead = await get('sted', `id=${shared.x}`);
  check(
    'seal: a swapped sealed name is refused on read',
    swappedRead.status === 500 &&
      swappedRead.text === '{"ok":false,"fejl":"server"}' &&
      !swappedRead.text.includes('Forsegl to'),
    brief(swappedRead),
  );
  const swappedList = await get('steder');
  check(
    'seal: steder never shows the swapped name under the other id',
    swappedList.status !== 200 ||
      !(swappedList.json?.steder ?? []).some(p => p.id === shared.x && p.navn === 'Forsegl to'),
    brief(swappedList),
  );
  const direct = phpRaw(
    "try { echo json_encode(open_sealed('sted', 'navn', $argv[1], db_run('SELECT navn FROM sted WHERE id = ?', [$argv[1]])->fetchColumn())); } catch (Throwable $e) { echo 'kastet'; }",
    [shared.x],
  );
  check(
    'seal: open_sealed throws on the swapped value',
    direct.stdout.trim() === 'kastet',
    direct.stdout.slice(0, 80),
  );
  swap();
  check(
    'seal: swapped back it reads again',
    (await get('sted', `id=${shared.x}`)).json?.sted?.navn === 'Forsegl en',
  );
}

async function forgedSignaturesAreRefused() {
  const first = await publish();
  check(
    'publish: a signed publish through the API works',
    first.slut.status === 200 && first.slut.json?.nr === 1,
    brief(first.slut),
  );
  const refusalsBefore = sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n;
  const repeat = await finishPublish(first.body);
  check('publish: a repeated udgiv-slut is 409 rev', refused(repeat, 409, 'rev'), brief(repeat));
  check(
    'publish: and writes no refusal line',
    sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n === refusalsBefore,
  );
  const flipped = await post('udgiv-start', {});
  const flipNr = flipped.json?.nr;
  const flipRoot = merkle((flipped.json?.blade ?? []).map(leafHash)).toString('hex');
  const flipMessage = Buffer.from(
    [
      'bmo-studio/v1/udgivet',
      flipNr,
      iso(flipped.json?.tid),
      flipped.json?.noegle,
      flipRoot,
      flipped.json?.log,
    ].join('\n'),
  );
  const otherEd = crypto.generateKeyPairSync('ed25519');
  const wrongKey = await finishPublish({
    nr: flipNr,
    rod: flipRoot,
    ed: crypto.sign(null, flipMessage, otherEd.privateKey).toString('base64url'),
    ml: crypto.sign(null, flipMessage, ml.privateKey).toString('base64url'),
  });
  check(
    'publish: a signature from another Ed25519 key is refused',
    wrongKey.status === 422 || wrongKey.status === 409,
    brief(wrongKey),
  );

  const fileName = path.join(data, 'udgivet.json');
  const good = fs.readFileSync(fileName, 'utf8');
  check('verify: the untouched file passes udgivet tjek', admin(['udgivet', 'tjek']).status === 0);
  const doc = JSON.parse(good);
  const index = doc.blade.findIndex(t => t.includes('Forsegl'));
  const target = index >= 0 ? index : 0;
  doc.blade[target] = doc.blade[target].replace(/"by":"[^"]*"/, '"by":"Andetsteds"');
  fs.writeFileSync(fileName, JSON.stringify(doc));
  const tampered = admin(['udgivet', 'tjek']);
  check(
    'verify: a changed entry in udgivet.json is dropped',
    tampered.status === 1 &&
      new RegExp(`Sted nr\\. ${target + 1} passer ikke`).test(tampered.stdout),
    tampered.stdout.slice(0, 300),
  );
  check(
    'verify: the other places are kept',
    new RegExp(`${doc.blade.length - 1} af ${doc.blade.length} steder passer`).test(
      tampered.stdout,
    ),
    tampered.stdout.slice(0, 300),
  );
  const status = phpRun(
    'require_once getenv("STUDIO_APP") . "/publish-check.php"; echo json_encode(publish_status()["check"]["dropped"] ?? null);',
  );
  check(
    'verify: publish_status drops only that place',
    JSON.stringify(status) === JSON.stringify([target]),
    status,
  );
  doc.hash[target] = leafHash(doc.blade[target]).toString('hex');
  fs.writeFileSync(fileName, JSON.stringify(doc));
  check(
    'verify: a changed hash list breaks the signed root',
    admin(['udgivet', 'tjek']).status === 1,
  );
  fs.writeFileSync(fileName, good);
  check('verify: restored file passes again', admin(['udgivet', 'tjek']).status === 0);

  const chainGood = admin(['logbog', 'tjek']);
  check(
    'chain: the Logbog is whole before the attack',
    chainGood.status === 0,
    chainGood.stdout.slice(0, 200),
  );
  shared.line = sql('SELECT nr, tid FROM logbog ORDER BY nr LIMIT 1 OFFSET 2')[0];
  sql('UPDATE logbog SET tid = tid + 1 WHERE nr = ?', [shared.line.nr]);
  check(
    'chain: a changed time on a Logbog line breaks the chain',
    admin(['logbog', 'tjek']).status !== 0,
  );
  const view = await get('logbog', 'antal=5');
  check('chain: the logbog route says hel false', view.json?.hel === false, brief(view));
  shared.security = await get('sikkerhed');
}

async function aBrokenChainIsShown() {
  const logRow = (shared.security.json?.tjek ?? []).find(r => r.id === 'logbog');
  check('chain: the Sikkerhed logbog row is red', logRow?.ok === false, logRow);
  const rechain = () =>
    phpRun(
      "$q = db_run('SELECT kaede, aaben FROM logbog WHERE nr = ?', [(int) $argv[1] - 1])->fetch(); $p = hex2bin($q['kaede']); $o = hex2bin($q['aaben']); foreach (db_run('SELECT nr, tid, medlem, art, tekst FROM logbog WHERE nr >= ? ORDER BY nr', [(int) $argv[1]])->fetchAll() as $r) { $t = log_text($r); $c = log_link($p, (int) $r['nr'], (int) $r['tid'], $r['medlem'], (string) $r['art'], $t); $a = log_open_link($o, (int) $r['nr'], (int) $r['tid'], $r['medlem'], (string) $r['art'], $t); db_run('UPDATE logbog SET kaede = ?, aaben = ? WHERE nr = ?', [$c, $a, $r['nr']]); $p = hex2bin($c); $o = hex2bin($a); $n = (int) $r['nr']; } log_anchor_save($n, bin2hex($p)); echo '1';",
      [shared.line.nr],
    );
  const rechained = rechain();
  const afterRechain = admin(['logbog', 'tjek']);
  check(
    'chain: an attacker with the key rewrites both chains over the change',
    afterRechain.status === 0,
    [rechained, afterRechain.stdout],
  );
  const rewritten = admin(['udgivet', 'tjek']);
  check(
    'chain: udgivet tjek still sees the rewrite under the signed head',
    rewritten.status === 1 && /Logbogen passer ikke/.test(rewritten.stdout),
    rewritten.stdout.slice(-200),
  );
  const rows = (await get('sikkerhed')).json?.tjek ?? [];
  check(
    'chain: Sikkerhed turns udgivelser and logbog red after the rewrite',
    rows.find(r => r.id === 'udgivelser')?.ok === false &&
      rows.find(r => r.id === 'logbog')?.ok === false,
    rows.filter(r => ['udgivelser', 'logbog'].includes(r.id)),
  );
  sql('UPDATE logbog SET tid = ? WHERE nr = ?', [shared.line.tid, shared.line.nr]);
  rechain();
  check('chain: put back, udgivet tjek passes again', admin(['udgivet', 'tjek']).status === 0);
  const art = sql('SELECT nr, art FROM logbog ORDER BY nr DESC LIMIT 1')[0];
  sql("UPDATE logbog SET art = 'trin' WHERE nr = ?", [art.nr]);
  check(
    'chain: a changed kind on the last line breaks the chain',
    admin(['logbog', 'tjek']).status !== 0,
  );
  sql('UPDATE logbog SET art = ? WHERE nr = ?', [art.art, art.nr]);
  const lastNr = sql('SELECT MAX(nr) AS n FROM logbog')[0].n;
  phpRun(
    "db_run('CREATE TABLE angreb_kopi AS SELECT * FROM logbog WHERE nr = ?', [$argv[1]]); db_run('DELETE FROM logbog WHERE nr = ?', [$argv[1]]); echo '1';",
    [lastNr],
  );
  check(
    'chain: a deleted last line is seen',
    admin(['logbog', 'tjek']).status !== 0 || admin(['udgivet', 'tjek']).status !== 0,
  );
  phpRun(
    "db_run('INSERT INTO logbog SELECT * FROM angreb_kopi'); db_run('DROP TABLE angreb_kopi'); echo '1';",
  );
  check('chain: restored it is whole again', admin(['logbog', 'tjek']).status === 0);

  for (const query of [
    'foer=abc',
    'antal=-1',
    'antal=100000',
    'art=..%2F..%2Fetc',
    "art=afvist'--",
    'foer[]=1',
    'antal=1e9',
  ]) {
    const r = await get('logbog', query);
    check(
      `params: logbog ${query} is answered cleanly`,
      [200, 400, 422].includes(r.status),
      brief(r),
    );
  }
}

export async function forgedPublications() {
  await forgedSignaturesAreRefused();
  await aBrokenChainIsShown();
}
