import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { tokenizer } from 'acorn';
import postcss from 'postcss';
import { buildStudio } from '../../studio/build.mjs';
import { buildSite } from '../../tools/release/build.mjs';
import { withoutComments } from '../../tools/release/comments.mjs';
import { creditOf, withCredit } from '../../tools/release/credit.mjs';
import { filesIn } from '../../tools/release/files.mjs';
import { nameModules } from '../../tools/release/modules.mjs';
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

const write = (name, files) => {
  const site = path.join(folder, name);
  for (const [file, lines] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(site, file)), { recursive: true });
    writeFileSync(path.join(site, file), lines.join('\n'));
  }
  return site;
};

begin('stylesheets');
const link = file => `<link rel="stylesheet" href="${file}">`;
const SMALL = {
  '404.html': [link('/shared.css'), link('/lost.css')],
  'map/index.html': [
    link('lib/map.css'),
    link('../shared.css'),
    link('bar.css'),
    link('css/dock.css'),
  ],
  'shared.css': ['s { b: url(s.svg) }'],
  'lost.css': ['l {}'],
  'map/bar.css': ['a { b: url("x.svg") }'],
  'map/css/dock.css': ['a { b: url(../y.svg) url(z.svg) url(/s.svg) url(data:x) }'],
  'map/lib/map.css': ['m {}'],
  'map/open.js': ["load('css/dock.css');"],
};

const joinedSite = (name, others) => {
  const site = write(name, { ...SMALL, ...others });
  joinStylesheets(site);
  return site;
};

const small = joinedSite('small');
const smallFile = file => readFileSync(path.join(small, file), 'utf8');
const addresses = file => [...smallFile(file).matchAll(/href="([^"]+)/g)].map(([, href]) => href);
check(
  'a page gets one stylesheet, and a library keeps its own',
  addresses('map/index.html').join() === 'lib/map.css,index.css',
  addresses('map/index.html'),
);
check(
  'a page that opens anywhere asks for it from the root',
  addresses('404.html').join() === '/404.css',
  addresses('404.html'),
);
check(
  'addresses inside are followed to their new place',
  smallFile('map/index.css') ===
    's { b: url(../s.svg) }\na { b: url("x.svg") }\na { b: url(y.svg) url(css/z.svg) url(/s.svg) url(data:x) }',
  smallFile('map/index.css'),
);
const sheetsLeft = filesIn(small).filter(file => file.endsWith('.css'));
check(
  'only the one a script asks for stays',
  sheetsLeft.join() === '404.css,map/css/dock.css,map/index.css,map/lib/map.css',
  sheetsLeft,
);
check(
  'an import stops the release',
  throws(() => joinedSite('importing', { 'lost.css': ['@import url(x.css);'] })),
);
check(
  'a name that is taken stops the release',
  throws(() => joinedSite('taken', { 'map/index.css': ['a {}'] })),
);

begin('modules');
const ENTRY = '<script type="module" src="map.js"></script>';
const SOON = '<link rel="modulepreload" href="late.js" fetchpriority="low">';
const tree = write('tree', {
  'map/index.html': ['<h1>', ENTRY, '</h1>'],
  'map/eager.html': [SOON, ENTRY],
  'map/map.js': [
    "import { a } from './js/a.js';",
    "import '../shared.js';",
    "import('./late.js');",
  ],
  'map/js/a.js': ["export * from './b.js';", 'export const a = 1;'],
  'map/js/b.js': ["import '../../shared.js';", "import { a } from './a.js';"],
  'map/late.js': ["import './js/later.js';"],
  'map/js/later.js': [''],
  'shared.js': [''],
  'plain.html': ['<p>'],
});
nameModules(tree);

const namesIn = page =>
  [...page.matchAll(/modulepreload" href="([^"]+)/g)].map(([, href]) => href).join();

const named = readFileSync(path.join(tree, 'map/index.html'), 'utf8');
const eager = readFileSync(path.join(tree, 'map/eager.html'), 'utf8');
check(
  'a page names each module it starts with once, and none that comes later',
  namesIn(named) === 'js/a.js,../shared.js,js/b.js',
  named,
);
check(
  'a later script that the page names itself brings what it needs',
  namesIn(eager) === 'late.js,js/a.js,../shared.js,js/later.js,js/b.js',
  eager,
);
check('they stand before the script that needs them', named.endsWith(`>\n${ENTRY}\n</h1>`), named);
check(
  'a page without modules is left alone',
  readFileSync(path.join(tree, 'plain.html'), 'utf8') === '<p>',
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

// What came to SQLite after 3.26, the oldest it has to run on. Computers people test on have newer.
const NEWER_SQL =
  /\b(VACUUM INTO|RETURNING|DROP COLUMN|STRICT|MATERIALIZED|NULLS (FIRST|LAST)|IS (NOT )?DISTINCT FROM|(RIGHT|FULL) JOIN)\b|->>|\b(iif|unixepoch|concat_ws)\(/;

const checkQueries = built => {
  const endpoints = filesIn(built).filter(file => file.endsWith('.php'));
  const newer = endpoints.filter(file =>
    NEWER_SQL.test(readFileSync(path.join(built, file), 'utf8')),
  );
  check('there are endpoints in it', endpoints.length > 0);
  check('no query asks for more than SQLite 3.26 has', !newer.length, newer);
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
checkQueries(builtSite);

begin('studio');
buildStudio(path.join(folder, 'studio'));
const pages = path.join(folder, 'studio/public');
checkScripts(path.join(ROOT, 'studio/public'), pages, /^assets\/(vendor\/|map\/maplibre-gl)/);
checkQueries(path.join(folder, 'studio/app'));
const html = readFileSync(path.join(pages, 'index.html'), 'utf8');
const parts = html.match(/<(script|link rel="stylesheet")[^>]*"\/assets\/[^>]*>/g);
check(
  'every script and stylesheet is held to its hash',
  parts.every(part => part.includes('integrity="sha384-')),
);

finish();
