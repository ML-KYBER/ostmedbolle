import { readFileSync } from 'node:fs';
import path from 'node:path';

const SITE = 'https://ostmedbolle.dk';

const ANSWERS = [
  ['/robots.txt', 200],
  ['/llms.txt', 200],
  ['/api/score.php', 200],
  ['/api/steder.php', 200],
  ['/api/lib/http.php', 403],
  ['/assets/js/', 403],
  ['/findes-ikke', 404],
  ['/kort/findes-ikke', 404],
  ['/stem', 302, `${SITE}/kort/#stem`],
  ['/jul/', 302, `${SITE}/taarnet/`],
  ['http://ostmedbolle.dk/', 301, `${SITE}/`],
  ['https://www.ostmedbolle.dk/', 301, `${SITE}/`],
];

const ask = address => fetch(new URL(address, SITE), { redirect: 'manual', cache: 'no-store' });

const checkAnswer = async ([address, status, to = null]) => {
  const answer = await ask(address);
  const good = answer.status === status && answer.headers.get('location') === to;
  return good ? null : `${address}: ${answer.status} ${answer.headers.get('location') ?? ''}`;
};

const checkFile = async (folder, file) => {
  const address = `/${file.replace(/(^|\/)index\.html$/, '$1')}`;
  const answer = await ask(address);
  const same = (await answer.text()) === readFileSync(path.join(folder, file), 'utf8');
  return same ? null : `${address}: not the file that was sent (${answer.status})`;
};

/** Files a page asks for in its own markup. */
const askedFor = (folder, page) => {
  const html = readFileSync(path.join(folder, page), 'utf8');
  const base = html.includes('<base href="/">') ? '' : path.dirname(page);
  return [
    ...html.matchAll(/<(?:script|link rel="stylesheet")[^>]* (?:src|href)="([^"?]+\.(?:js|css))/g),
  ].map(([, file]) => (file.startsWith('/') ? file.slice(1) : path.join(base, file)));
};

/** Asks the live site for its pages and what they load, and holds the answers up against what was sent. */
export const checkSite = async (folder, files) => {
  const pages = files.filter(file => /(^|\/)index\.html$/.test(file) && !file.startsWith('pitch/'));
  const parts = [...new Set(pages.flatMap(page => askedFor(folder, page)))];
  const results = await Promise.all([
    ...ANSWERS.map(checkAnswer),
    ...[...pages, ...parts].map(file => checkFile(folder, file)),
  ]);
  return results.filter(Boolean);
};
