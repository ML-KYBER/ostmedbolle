import { readFileSync } from 'node:fs';
import path from 'node:path/posix';
import { parse } from 'acorn';
import { filesIn, rewrite } from './files.mjs';

const ENTRY = /<script type="module" src="([^"]+)"><\/script>/g;
const SOON = /<link rel="modulepreload" href="([^"]+)" fetchpriority="low">\n/g;

/**
 * A browser learns what a module needs when it has read it, so it finds a deep tree one round trip at a time.
 * Every page therefore names all the modules it starts with, at low priority: the first picture goes first.
 * A page that always fetches more right after its start names that script itself; what it needs joins the list.
 */
export const nameModules = site => {
  const known = new Map();
  const importsOf = file => {
    if (!known.has(file)) {
      const text = readFileSync(path.join(site, file), 'utf8');
      const { body } = parse(text, { ecmaVersion: 'latest', sourceType: 'module' });
      const sources = body.flatMap(({ source }) => (source ? [source.value] : []));
      known.set(
        file,
        sources.map(source => path.join(path.dirname(file), source)),
      );
    }
    return known.get(file);
  };

  for (const page of filesIn(site).filter(file => file.endsWith('.html')))
    rewrite(path.join(site, page), html => {
      const folder = path.dirname(page);
      const entries = [...html.matchAll(ENTRY)];
      if (!entries.length) return html;
      const own = [...entries, ...html.matchAll(SOON)].map(([, address]) =>
        path.join(folder, address),
      );
      const found = new Set(own);
      for (const file of found) for (const next of importsOf(file)) found.add(next);
      const links = [...found]
        .slice(own.length)
        .map(file => path.relative(folder, file))
        .map(address => `<link rel="modulepreload" href="${address}" fetchpriority="low">\n`);
      return html.replace(entries[0][0], `${links.join('')}${entries[0][0]}`);
    });
};
