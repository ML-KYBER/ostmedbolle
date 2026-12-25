import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { tokenizer } from 'acorn';
import postcss from 'postcss';
import { buildStudio } from '../../studio/build.mjs';
import { buildSite } from '../../tools/release/build.mjs';
import { withoutComments } from '../../tools/release/comments.mjs';
import { creditOf, withCredit } from '../../tools/release/credit.mjs';
import { filesIn } from '../../tools/release/files.mjs';
import { withHashes } from '../../tools/release/policy.mjs';
import { joinStylesheets } from '../../tools/release/stylesheets.mjs';
import { ROOT } from '../support/paths.mjs';
import { createSuite } from '../support/suite.mjs';

const { check, begin, finish } = createSuite();

const throws = act => {
  try {
    act();
    return false;
  } catch {
    return true;
  }
};

begin('comments');
const script = withoutComments['.js'];
const SCRIPTS = [
  ['a line of its own goes', 'a();\n// why\nb();\n', 'a();\nb();\n'],
  ['a block of its own goes', 'a();\n  /**\n   * why\n   */\nb();\n', 'a();\nb();\n'],
  ['the end of a line goes', 'a(); // why\nb();\n', 'a();\nb();\n'],
  ['an address in a string stays', "a('https://x.dk'); // why\n", "a('https://x.dk');\n"],
  ['a slash in a pattern stays', 'a(/\\/\\/[/*]/);\n', 'a(/\\/\\/[/*]/);\n'],
  ['a template stays', 'a(`// ${b /* why */} /* no */`);\n', 'a(`// ${b} /* no */`);\n'],
  ['two in a row go', '// one\n// two\na();', 'a();'],
];
for (const [name, before, after] of SCRIPTS)
  check(name, script(before) === after, JSON.stringify(script(before)));
const sheet = withoutComments['.css'];
check(
  'a stylesheet keeps its strings and addresses',
  sheet('a { content: "/* no */"; }\n/* why */\nb { background: url(data:x//y); }\n') ===
    'a { content: "/* no */"; }\nb { background: url(data:x//y); }\n',
);
check(
  'a script that does not parse stops the release',
  throws(() => script('const = 1;')),
);

begin('credit');
const boxes = creditOf('<!-- me -->\n<!-- 2026 -->\n\n<!doctype html>\n');
check('a page keeps its box', boxes['.html'] === '<!-- me -->\n<!-- 2026 -->');
check('a script gets it as comments', boxes['.js'] === '/* me */\n/* 2026 */');
const marked = withCredit('a();\n', boxes['.js']);
check('it goes on top', marked === '/* me */\n/* 2026 */\n\na();\n');
check('it goes on once', withCredit(marked, boxes['.js']) === marked);
check(
  'a page without one stops the release',
  throws(() => creditOf('<!doctype html>\n')),
);

begin('policy');
const policy = "script-src 'self' SCRIPT_HASHES; style-src 'self' STYLE_HASHES";
const page =
  '<script src="x.js"></script><script>alert(\'Hello, world.\');</script><style>b{}</style>';
// The example from the specification of the content policy.
const EXAMPLE = "script-src 'self' 'sha256-qznLcsROx4GACP2dm0UCKCzCG+HiZ1guq6ZZDob/Tng=';";
check('an inline script is allowed by its hash', withHashes(policy, [page]).startsWith(EXAMPLE));
check(
  'the same script on two pages is named once',
  withHashes(policy, [page, page]) === withHashes(policy, [page]),
);
check(
  'a policy without a place for hashes stops the release',
  throws(() => withHashes('', [page])),
);

const folder = mkdtempSync(path.join(tmpdir(), 'release-test-'));
process.on('exit', () => rmSync(folder, { recursive: true, force: true }));

begin('stylesheets');
const link = file => `<link rel="stylesheet" href="${file}?v=1">`;
const small = path.join(folder, 'small');
const SMALL = {
  'map/index.html': [link('bar.css'), link('css/dock.css'), link('/shared.css'), link('a.css')],
  'other/index.html': [link('../shared.css'), link('b.css'), link('lazy.css'), link('c.css')],
  'map/bar.css': ['a { b: url("x.svg") }'],
  'map/css/dock.css': ['a { b: url(../y.svg) url(z.svg) url(/s.svg) url(data:x) }'],
  'map/a.css': ['a {}'],
  'shared.css': ['s {}'],
  'other/b.css': ['b {}'],
  'other/c.css': ['c {}'],
  'other/lazy.css': ['l {}'],
  'other/open.js': ["load('lazy.css');"],
};
for (const [file, lines] of Object.entries(SMALL)) {
  mkdirSync(path.dirname(path.join(small, file)), { recursive: true });
  writeFileSync(path.join(small, file), lines.join('\n'));
}
joinStylesheets(small);
const smallFile = file => readFileSync(path.join(small, file), 'utf8');
const addresses = file => [...smallFile(file).matchAll(/href="([^"?]+)/g)].map(([, href]) => href);
check(
  'neighbours become one file, a shared one stays',
  addresses('map/index.html').join() === 'page.css,/shared.css,a.css',
  addresses('map/index.html'),
);
check(
  'one that a script asks for stays',
  addresses('other/index.html').join() === '../shared.css,b.css,lazy.css,c.css',
  addresses('other/index.html'),
);
check(
  'addresses inside are followed to their new place',
  smallFile('map/page.css') ===
    'a { b: url("x.svg") }\na { b: url(y.svg) url(css/z.svg) url(/s.svg) url(data:x) }',
  smallFile('map/page.css'),
);
const importing = path.join(folder, 'importing');
cpSync(small, importing, { recursive: true });
writeFileSync(path.join(importing, 'other/lazy.css'), '@import url(x.css);');
writeFileSync(path.join(importing, 'other/open.js'), '');
check(
  'an import stops the release',
  throws(() => joinStylesheets(importing)),
);

/** What the browser reads of a script: everything but spaces and comments. */
const tokens = text =>
  [...tokenizer(text, { ecmaVersion: 'latest', sourceType: 'module' })]
    .map(({ type, value }) => `${type.label} ${value?.pattern ?? value}`)
    .join('\n');

const checkScripts = (source, built, byOthers) => {
  const read = (from, file) => readFileSync(path.join(from, file), 'utf8');
  const credit = creditOf(read(built, 'index.html'))['.js'];
  const scripts = filesIn(built).filter(file => /\.m?js$/.test(file) && !byOthers.test(file));
  const changed = scripts.filter(file => tokens(read(built, file)) !== tokens(read(source, file)));
  const chatty = scripts.filter(file => /^\s*\/[/*]/m.test(read(built, file).slice(credit.length)));
  check('there are scripts in it', scripts.length > 0);
  check('every script does what its source does', !changed.length, changed);
  check('no script carries our comments', !chatty.length, chatty);
};

/** Every rule a page gets, in the order it gets them, with addresses from the root of the site. */
const rulesOf = (site, page) => {
  const pageHtml = readFileSync(path.join(site, page), 'utf8');
  const links = [...pageHtml.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)];
  const sheets = links.map(([, href]) => new URL(href, `https://x.dk/${page}`).pathname);
  return sheets.flatMap(sheet => {
    const root = postcss.parse(readFileSync(path.join(site, sheet), 'utf8'));
    root.walkComments(comment => comment.remove());
    root.walkDecls(declaration => {
      declaration.value = declaration.value.replace(
        /url\((["']?)(?!["']?data:)([^"')]+)\1\)/g,
        (_, quote, address) => `url(${new URL(address, `https://x.dk${sheet}`).pathname})`,
      );
    });
    return root.nodes.map(node => node.toString().replace(/\s+/g, ' '));
  });
};

begin('site');
const [ownSite, builtSite] = [path.join(ROOT, 'site'), path.join(folder, 'site')];
const siteFiles = buildSite(builtSite);
checkScripts(ownSite, builtSite, /^(assets\/three|kort\/lib)\//);
const sitePages = siteFiles.filter(file => file.endsWith('.html'));
const dressedAnew = sitePages.filter(
  file => rulesOf(ownSite, file).join('\n') !== rulesOf(builtSite, file).join('\n'),
);
check('every page gets the same rules in the same order', !dressedAnew.length, dressedAnew);

begin('studio');
buildStudio(path.join(folder, 'studio'));
const pages = path.join(folder, 'studio/public');
checkScripts(path.join(ROOT, 'studio/public'), pages, /^assets\/(vendor\/|map\/maplibre-gl)/);
const html = readFileSync(path.join(pages, 'index.html'), 'utf8');
const parts = html.match(/<(script|link rel="stylesheet")[^>]*"\/assets\/[^>]*>/g);
check(
  'every script and stylesheet is held to its hash',
  parts.every(part => part.includes('integrity="sha384-')),
);

finish();
