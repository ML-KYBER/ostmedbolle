import { createHash } from 'node:crypto';

const inline = (html, tag) =>
  [...html.matchAll(new RegExp(`<${tag}(?![^>]*\\bsrc=)[^>]*>(.*?)</${tag}>`, 'gis'))].map(
    ([, body]) => `'sha256-${createHash('sha256').update(body).digest('base64')}'`,
  );

/** Writes the hash of every inline script and style in the pages into the content policy. */
export const withHashes = (htaccess, pages) => {
  const hashes = tag => [...new Set(pages.flatMap(html => inline(html, tag)))].sort().join(' ');
  const places = { SCRIPT_HASHES: hashes('script'), STYLE_HASHES: hashes('style') };
  let text = htaccess;
  for (const [place, value] of Object.entries(places)) {
    if (!text.includes(place) || !value) throw new Error(`Nothing to put in place of ${place}`);
    text = text.replaceAll(place, value);
  }
  return text;
};
