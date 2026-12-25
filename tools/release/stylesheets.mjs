import { createHash } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path/posix';
import { filesIn, rewrite } from './files.mjs';

const LINK = /<link rel="stylesheet" href="([^"?]+)(?:\?[^"]*)?">/g;
const NEIGHBOURS = new RegExp(`${LINK.source}(?:\\s*${LINK.source})+`, 'g');
const RELATIVE_URL = /url\((["']?)(?!["']?(?:data:|#|\/|https?:))([^"')]+)\1\)/g;
const BY_OTHERS = /(^|\/)lib\//;

/** Where a page looks for a file, from the root of the site. */
const fromRoot = (page, address) =>
  address.startsWith('/') ? address.slice(1) : path.join(path.dirname(page), address);

const linkedIn = (page, html) => [...html.matchAll(LINK)].map(([, href]) => fromRoot(page, href));

const moved = (css, from, to) =>
  css.replace(
    RELATIVE_URL,
    (_, quote, address) => `url(${quote}${path.join(path.relative(to, from), address)}${quote})`,
  );

const timesIn = list => {
  const times = new Map();
  for (const item of list) times.set(item, (times.get(item) ?? 0) + 1);
  return times;
};

/**
 * In the source a page has one stylesheet for each of its parts. Side by side they become one file,
 * so a visitor waits for one answer. A sheet that another page or a script asks for keeps its own address.
 */
export const joinStylesheets = site => {
  const read = file => readFileSync(path.join(site, file), 'utf8');
  const files = filesIn(site);
  const pages = files.filter(file => file.endsWith('.html'));
  const scripts = files.filter(file => /\.m?js$/.test(file) && !BY_OTHERS.test(file)).map(read);
  const pagesOf = timesIn(pages.flatMap(page => [...new Set(linkedIn(page, read(page)))]));
  const isOwn = sheet =>
    pagesOf.get(sheet) === 1 &&
    !BY_OTHERS.test(sheet) &&
    !scripts.some(script => script.includes(path.basename(sheet)));

  const join = (page, sheets, name) => {
    const folder = path.dirname(sheets[0]);
    const css = sheets.map(sheet => moved(read(sheet), path.dirname(sheet), folder)).join('\n');
    if (/@(import|charset)\b/.test(css)) throw new Error(`${page}: an @import or @charset is lost`);
    for (const sheet of sheets) rmSync(path.join(site, sheet));
    writeFileSync(path.join(site, folder, name), css);
    const version = createHash('sha256').update(css).digest('hex').slice(0, 8);
    const address = path.join(path.relative(path.dirname(page), folder), name);
    return `<link rel="stylesheet" href="${address}?v=${version}">`;
  };

  for (const page of pages) {
    let made = 0;
    rewrite(path.join(site, page), html =>
      html.replace(NEIGHBOURS, links => {
        const groups = [];
        for (const [link, href] of links.matchAll(LINK)) {
          const sheet = fromRoot(page, href);
          const own = isOwn(sheet);
          if (own && groups.at(-1)?.own) groups.at(-1).sheets.push(sheet);
          else groups.push({ own, link, sheets: [sheet] });
        }
        return groups
          .map(({ link, sheets }) =>
            sheets.length > 1
              ? join(page, sheets, `page${++made > 1 ? `-${made}` : ''}.css`)
              : link,
          )
          .join('\n');
      }),
    );
  }
};
