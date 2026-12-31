import { randomBytes } from 'node:crypto';
import { makeTeam, publicationMessage, rootHex } from '../../support/studio/team.mjs';
import { call, check, confirmFor, ref, shared } from './common.mjs';
import { newId } from './new-key.mjs';

const b64u = bytes => Buffer.from(bytes).toString('base64url');
const boxOf = size => b64u(Buffer.concat([Buffer.of(1), randomBytes(size - 1)]));
const said = ({ status, body }) => [status, body.fejl, body.felt].filter(Boolean).join(' ');

/** Sends something made with the first key from a phone that has the second one. */
export async function theOldKeyIsWorthless() {
  const { pA } = shared;
  const old = { ...makeTeam(shared.firstSecret), ...ref.teamKeys(shared.firstSecret) };
  const sealed = (label, id) => b64u(ref.sealValue(label, old.draftKey, id, 1, 'gammel'));
  const refused = async (name, h, body, want) => {
    const got = said(await call(pA, h, body));
    check(`old key: ${name}`, got === want, got);
  };

  const id = newId();
  await refused('no draft', 'kladde-gem', { id, rev: 0, boks: sealed('kladde', id) }, '403 laast');
  const boks = b64u(Buffer.concat([Buffer.of(1, 2), randomBytes(60)]));
  const sig = old.ed(`bmo-studio/v1/kladde|2|${id}|0|${boks}`);
  const [draft, signed] = [
    { id, rev: 0, boks },
    { id, rev: 0, boks, sig },
  ];
  await refused('no draft without a signature', 'kladde-gem', draft, '422 ugyldig sig');
  await refused('no draft with its signature', 'kladde-gem', signed, '422 ugyldig sig');
  await confirmFor(pA, 'ret');
  const { sted } = shared.visit;
  const { besog } = (await call(pA, 'sted', null, `&id=${sted}`)).body.sted;
  const visit = besog.find(item => item.uid === shared.note);
  const besoeg = { id: visit.id, rev: visit.rev, note: sealed('note', visit.uid) };
  await refused('no private note', 'besoeg-gem', { sted, besoeg }, '403 laast');

  const pk = b64u(ref.statsPublic(shared.firstSecret));
  const key = { pk, sig: old.ed(`bmo-stat/v1/noegle|${pk}`), behold: [] };
  await refused('no key for the statistics', 'statistik-noegle', key, '422 ugyldig sig');
  await refused('no boxes moved', 'bokse-gem', { bokse: [], sig: old.ed('x') }, '409 rev');

  const ed = b64u(randomBytes(32));
  const ml = b64u(randomBytes(2592));
  const team = { hold_nr: 3, hold: boxOf(1661), ed, ml, aftryk: boxOf(61), forrige: boxOf(61) };
  const next = { ...team, sig: old.ed(`bmo-studio/v1/holdskifte|3|${ed}|${ml}`) };
  await refused('Face ID for something else is not enough', 'hold-skift', next, '403 trin');
  await confirmFor(pA, 'skift');
  await refused('no new key', 'hold-skift', next, '422 ugyldig sig');

  const { nr, tid, blade, log } = (await call(pA, 'udgiv-start', {})).body;
  const rod = rootHex(blade);
  const time = new Date(tid * 1000).toISOString().replace('.000Z', 'Z');
  for (const number of [1, 2]) {
    const message = publicationMessage(nr, time, number, rod, log);
    const signed = { nr, rod, ed: old.ed(message), ml: old.ml(message) };
    await confirmFor(pA, 'udgiv');
    await refused(`no map signed as key ${number}`, 'udgiv-slut', signed, '422 ugyldig ed');
  }
}
