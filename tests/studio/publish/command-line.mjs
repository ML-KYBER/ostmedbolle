import fs from 'node:fs';
import { publicationMessage } from '../../support/studio/team.mjs';
import { check, flipHex, iso, refused, shared, confirmedForPublishing } from './common.mjs';
import { publishWith } from './publication.mjs';

export async function commandLineCatchesTampering() {
  const tamper = (change, pattern, label, code = 1) => {
    const file = JSON.parse(shared.original);
    change(file);
    fs.writeFileSync(shared.site.file(), JSON.stringify(file));
    const run = shared.site.admin(['udgivet', 'tjek']);
    check(`cli tamper: ${label}`, run.code === code && pattern.test(run.out), run.out);
    fs.writeFileSync(shared.site.file(), shared.original);
  };
  tamper(
    file => {
      file.blade[4] = file.blade[4].replace('"navn":"', '"navn":"X');
    },
    /117 af 118 steder passer[\s\S]*Sted nr\. 5 passer ikke/,
    'one byte in a leaf drops that place and keeps the rest',
  );
  tamper(
    file => {
      file.hash[7] = flipHex(file.hash[7]);
    },
    /Roden passer ikke/,
    'a changed hash entry refuses the file',
  );
  tamper(
    file => {
      file.rod = flipHex(file.rod);
    },
    /Ed25519-signaturen passer ikke/,
    'a changed rod refuses the file',
  );
  tamper(
    file => {
      const sig = Buffer.from(file.sig.ed25519, 'base64url');
      sig[10] ^= 1;
      file.sig.ed25519 = sig.toString('base64url');
    },
    /Ed25519-signaturen passer ikke/,
    'a changed Ed25519 signature refuses the file',
  );
  tamper(
    file => {
      const sig = Buffer.from(file.sig.mldsa87, 'base64url');
      sig[100] ^= 1;
      file.sig.mldsa87 = sig.toString('base64url');
    },
    /ML-DSA-87-signaturen passer ikke/,
    'a changed ML-DSA-87 signature refuses the file',
  );
  tamper(
    file => {
      file.nr = 1;
    },
    /Ed25519-signaturen passer ikke/,
    'a changed nr refuses the file',
  );
  fs.writeFileSync(shared.site.file(), fs.readFileSync(shared.link));
  const rolled = shared.site.admin(['udgivet', 'tjek']);
  check(
    'cli: an older snapshot put back is flagged',
    rolled.code === 1 && /ældre fil er lagt tilbage/.test(rolled.out),
    rolled.out,
  );
  fs.writeFileSync(shared.site.file(), shared.original);
  fs.rmSync(shared.link);
  const noNode = shared.site.admin(['udgivet', 'tjek'], { STUDIO_NODE: '/findes/ikke/node' });
  check(
    'cli: without Node the ML-DSA-87 check fails closed',
    noNode.code === 1 && /kunne ikke tjekkes/.test(noNode.out),
    noNode.out,
  );

  shared.count = () => shared.site.sql('SELECT COUNT(*) AS n FROM udgivelse')[0].n;
  shared.unchanged = () => shared.site.read() === shared.original && shared.count() === 2;
  shared.someone = shared.places.find(
    place => place.id !== shared.toClose.id && place.id !== shared.toHide.id && place.besog > 0,
  );
  let someoneRev = shared.someone.rev;
  const changed = await publishWith(shared.api, shared.A, shared.team, {
    before: async () => {
      const reply = await shared.api.post(
        'sted-gem',
        { sted: { id: shared.someone.id, rev: someoneRev, web: 'https://example.com/ny' } },
        shared.A,
      );
      someoneRev = reply.json?.sted?.rev ?? someoneRev;
    },
  });
  check(
    'refused: data changed between start and slut is 409 rev',
    refused(changed.finish, 409, 'rev'),
    changed.finish?.text,
  );
  check('refused: nothing written after 409', shared.unchanged());
  const expired = await publishWith(shared.api, shared.A, shared.team, {
    before: async () => shared.site.advance(121),
  });
  check(
    'refused: an expired candidate is 409 rev',
    refused(expired.finish, 409, 'rev'),
    expired.finish?.text,
  );
  shared.A = shared.site.renew(shared.memberA);
  const unknownText = publicationMessage(4, iso(1), 1, 'ab'.repeat(32), '0'.repeat(64));
  confirmedForPublishing();
  const unknown = await shared.api.post(
    'udgiv-slut',
    {
      nr: 4,
      rod: 'ab'.repeat(32),
      ed: shared.team.ed(unknownText),
      ml: shared.team.ml(unknownText),
    },
    shared.A,
  );
  check('refused: an unknown candidate is 409 rev', refused(unknown, 409, 'rev'), unknown.text);
  const wrongNr = await publishWith(shared.api, shared.A, shared.team, { nr: 4 });
  check(
    'refused: a wrong nr is 409 rev',
    refused(wrongNr.finish, 409, 'rev'),
    wrongNr.finish?.text,
  );
  const lowNr = await publishWith(shared.api, shared.A, shared.team, { nr: 2 });
  check('refused: an old nr is 409 rev', refused(lowNr.finish, 409, 'rev'), lowNr.finish?.text);
  const afvistBefore = shared.site.sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0]
    .n;
  const foreign = await publishWith(shared.api, shared.A, shared.other);
  check(
    'refused: signatures from another team secret are 422',
    refused(foreign.finish, 422, 'ugyldig', 'ed'),
    foreign.finish?.text,
  );
  const onlyEd = await publishWith(shared.api, shared.A, shared.team, { mlBy: shared.other });
  check(
    'refused: only the Ed25519 signature valid is 422 ml',
    refused(onlyEd.finish, 422, 'ugyldig', 'ml'),
    onlyEd.finish?.text,
  );
  const onlyMl = await publishWith(shared.api, shared.A, shared.team, { edBy: shared.other });
  check(
    'refused: only the ML-DSA-87 signature valid is 422 ed',
    refused(onlyMl.finish, 422, 'ugyldig', 'ed'),
    onlyMl.finish?.text,
  );
  const afvistAfter = shared.site.sql("SELECT COUNT(*) AS n FROM logbog WHERE art = 'afvist'")[0].n;
  check(
    'refused: each bad signature writes an afvist line',
    afvistAfter - afvistBefore === 3,
    afvistAfter - afvistBefore,
  );
}
