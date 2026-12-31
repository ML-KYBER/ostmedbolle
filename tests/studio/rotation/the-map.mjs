import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { makeTeam, publicationMessage, rootHex } from '../../support/studio/team.mjs';
import { call, check, confirmFor, shared } from './common.mjs';

const iso = time => new Date(time * 1000).toISOString().replace('.000Z', 'Z');
const leafHash = leaf =>
  createHash('sha256')
    .update(Buffer.concat([Buffer.of(0), Buffer.from(leaf)]))
    .digest('hex');

/** The map as it was signed before anybody left. */
export async function theMapIsPublished() {
  const { t, pA } = shared;
  shared.firstTeam = makeTeam(t.secretOf('A', shared.passkeyA));
  await confirmFor(pA, 'udgiv');
  const { nr, tid, blade, log } = (await call(pA, 'udgiv-start', {})).body;
  shared.root = rootHex(blade);
  const message = publicationMessage(nr, iso(tid), 1, shared.root, log);
  const ed = shared.firstTeam.ed(message);
  const ml = shared.firstTeam.ml(message);
  const reply = await call(pA, 'udgiv-slut', { nr, rod: shared.root, ed, ml });
  check('map: published under the first key', reply.status === 200, JSON.stringify(reply.body));
}

/** Somebody who has left still has the first key, and can sign another list with it. */
function forged(text) {
  const { firstTeam } = shared;
  const file = JSON.parse(text);
  const [first, ...others] = file.blade;
  const blade = [JSON.stringify({ ...JSON.parse(first), navn: 'Et andet sted' }), ...others];
  const rod = rootHex(blade);
  const message = publicationMessage(file.nr, file.tid, 1, rod, file.log);
  const sig = { ed25519: firstTeam.ed(message), mldsa87: firstTeam.ml(message) };
  return { rod, text: JSON.stringify({ ...file, blade, hash: blade.map(leafHash), rod, sig }) };
}

export async function theLineForTheSite() {
  const { t, firstTeam, root } = shared;
  const good = t.cli('udgivet', 'noegle');
  const older = `1: ['${firstTeam.edPublic}', '${root}'], 2: '`;
  check('line: the first key counts for the list it signed', good.includes(older), good);

  const file = path.join(t.studio.data, 'udgivet.json');
  const text = fs.readFileSync(file, 'utf8');
  const other = forged(text);
  fs.writeFileSync(file, other.text);
  const said = t.cli('udgivet', 'noegle');
  fs.writeFileSync(file, text);
  const isLeftOut = !said.includes(other.rod) && !said.includes(firstTeam.edPublic);
  check('line: a list signed later with that key gets no line', isLeftOut, said);
  check('line: and it says so', said.includes('ikke i orden') && said.includes("{ 2: '"), said);
}
