import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../support/paths.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();

const PAGES = globSync(['*.md', 'docs/**/*.md', 'tools/*.md'], { cwd: ROOT });
const FOLDERS = ['site', 'studio', 'tools', 'tests', 'docs', 'pitch'];
// Made by a build or by the first request, or kept out of the repository on purpose.
const NOT_THERE = /^(tools\/map\/\.cache|studio\/dist|data)\//;

const LINK = /(?:\]\(|\b(?:href|src|srcset)=")(?!https?:|mailto:)([^)"\s]+)/g;
const links = text => [...text.matchAll(LINK)].map(([, to]) => to);
const names = text => [...text.matchAll(/`([\w.-]+\/[\w./-]+)`/g)].map(([, name]) => name);

const anchor = heading =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\d\s-]/gu, '')
    .trim()
    .replaceAll(' ', '-');

for (const page of PAGES) {
  const text = readFileSync(path.join(ROOT, page), 'utf8');
  for (const link of links(text)) {
    const [to, part] = link.split('#');
    const file = to ? path.join(ROOT, path.dirname(page), to) : path.join(ROOT, page);
    check(`${page}: ${link} exists`, existsSync(file));
    if (!part || !existsSync(file)) continue;
    const headings = [...readFileSync(file, 'utf8').matchAll(/^#+ (.+)$/gm)];
    check(
      `${page}: ${link} is a heading`,
      headings.some(([, heading]) => anchor(heading) === part),
    );
  }
  for (const name of names(text)) {
    if (!FOLDERS.includes(name.split('/')[0]) || NOT_THERE.test(name)) continue;
    check(`${page}: ${name} exists`, existsSync(path.join(ROOT, name)));
  }
}

const records = globSync('docs/decisions/*.md', { cwd: ROOT }).filter(
  file => !file.endsWith('README.md'),
);
const list = readFileSync(path.join(ROOT, 'docs/decisions/README.md'), 'utf8');
for (const record of records)
  check(`${record} is on the list`, list.includes(`(${path.basename(record)})`));

finish();
