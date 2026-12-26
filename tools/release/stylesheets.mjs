import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path/posix';
import { filesIn, rewrite } from './files.mjs';

const LINK = /<link rel="stylesheet" href="(?!lib\/)([^"]+)">/g;
const SIDE_BY_SIDE = new RegExp(`${LINK.source}(?:\\s*${LINK.source})*`, 'g');
const RELATIVE_URL = /url\((["']?)(?!["']?(?:data:|#|\/|https?:))([^"')]+)\1\)/g;
const BY_OTHERS = /(^|\/)(lib|three)\//;

/** Where a page looks for a file, from the root of the site. */
const fromRoot = (page, address) =>
  address.startsWith('/') ? address.slice(1) : path.join(path.dirname(page), address);

const moved = (css, from, to) =>
  css.replace(
    RELATIVE_URL,
    (_, quote, address) => `url(${quote}${path.join(path.relative(to, from), address)}${quote})`,
  );

/**
 * In the source a page names one stylesheet for each of its parts, and the pages share some of them.
 * A visitor gets them as one file per page, in the same order, so a page waits for one answer.
 * A sheet that a script asks for as well keeps its own address.
 */
export const joinStylesheets = site => {
  const read = file => readFileSync(path.join(site, file), 'utf8');
  const files = filesIn(site);
  const joined = new Set();

  const join = (page, addresses) => {
    const folder = path.dirname(page);
    const target = path.join(folder, `${path.basename(page, '.html')}.css`);
    if (existsSync(path.join(site, target))) throw new Error(`${target}: the name is taken`);
    const sheets = addresses.map(address => fromRoot(page, address));
    const css = sheets.map(sheet => moved(read(sheet), path.dirname(sheet), folder)).join('\n');
    if (/@(import|charset)\b/.test(css)) throw new Error(`${page}: an @import or @charset is lost`);
    writeFileSync(path.join(site, target), css);
    sheets.forEach(sheet => joined.add(sheet));
    const address = addresses[0].startsWith('/') ? `/${target}` : path.basename(target);
    return `<link rel="stylesheet" href="${address}">`;
  };

  for (const page of files.filter(file => file.endsWith('.html')))
    rewrite(path.join(site, page), html =>
      html.replace(SIDE_BY_SIDE, links =>
        join(
          page,
          [...links.matchAll(LINK)].map(([, address]) => address),
        ),
      ),
    );

  const scripts = files.filter(file => /\.m?js$/.test(file) && !BY_OTHERS.test(file)).map(read);
  const isAskedFor = sheet => scripts.some(script => script.includes(path.basename(sheet)));
  for (const sheet of joined) if (!isAskedFor(sheet)) rmSync(path.join(site, sheet));
};
