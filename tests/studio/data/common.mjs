import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../support/paths.mjs';
import { studioAdmin, studioBuild } from '../../support/studio/server.mjs';
import { createStudioSuite } from '../../support/studio/suite.mjs';
import { emptyFolder, freePort } from '../../support/server.mjs';
import { createStudioClient } from '../../support/studio/client.mjs';
import { createStudioSite } from '../../support/studio/site.mjs';

export const { check, finish } = createStudioSuite();

const build = studioBuild();

export const appFolder = path.join(build, 'app');

export const port = await freePort();

const site = createStudioSite('studio-data', { STUDIO_PORT: String(port) });

export const { data } = site;

export const scratch = emptyFolder('studio-data-files');

export const importText = execFileSync('node', [path.join(ROOT, 'studio/places-to-json.mjs')], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});

export const importFile = path.join(scratch, 'steder.json');

export const admin = args => studioAdmin(site.env, args);

export const { phpRaw, sql } = site;

export const phpRun = (code, input, args = []) => site.php(code, args, input);

export const count = table => sql(`SELECT COUNT(*) AS n FROM ${table}`)[0].n;

export let clock = 0;

export const setClock = seconds => {
  clock = seconds;
  fs.writeFileSync(path.join(data, 'test-offset'), String(seconds), { mode: 0o600 });
};

export const isoDay = extraDays =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Copenhagen' }).format(
    new Date(Date.now() + clock * 1000 + extraDays * 86400000),
  );

const round1 = x => Math.floor(x * 10 + 0.5) / 10;

const spread = list => Math.max(...list) - Math.min(...list);

export const jsBmo = v =>
  round1((v.ost * 2 + v.bolle * 3 + v.smor) / 6 - spread([v.ost, v.bolle, v.smor]) / 12);

export const jsKit = v =>
  round1(
    (v.sodt * 2 + v.kaffe + v.ost * 2 + v.bolle * 3 + v.smor) / 9 -
      spread([v.bolle, v.smor, v.ost, v.kaffe, v.sodt]) / 18,
  );

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const { mint } = site;

export const memberA = mint('Test A');

const memberB = mint('Test B');

const freshToken = who =>
  phpRaw('echo session_create($argv[1], $argv[2]);', [who.medlem, who.passkey]).stdout.trim();

let A = memberA.cookie;

export let B = memberB.cookie;

export const renew = () => {
  A = freshToken(memberA);
  B = freshToken(memberB);
};

export const serverLog = [];

const { request } = createStudioClient(port);

export const get = (h, query = '', cookie = A) =>
  request(`h=${h}${query ? '&' + query : ''}`, { cookie });

export const post = (h, body, cookie = A) => request(`h=${h}`, { method: 'POST', body, cookie });

export const refused = (r, status, code, field) =>
  r.status === status &&
  r.json?.ok === false &&
  r.json.fejl === code &&
  (field === undefined || r.json.felt === field);

export const leavesNow = () =>
  phpRun('echo json_encode(public_leaves());').map(text => ({ text, value: JSON.parse(text) }));

export const listPlaces = async () => (await get('steder')).json.steder;

export const shared = {};

export const first = p => p.besog.at(-1).dato;

export const compare = (x, y) => (x < y ? -1 : Number(x > y));

export const tally = () => ['sted', 'besoeg', 'aendring', 'logbog'].map(count).join(',');

export function sortKeysDeep(value) {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(k => [k, sortKeysDeep(value[k])]),
    );
  return value;
}
