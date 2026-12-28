import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { SITE } from '../support/paths.mjs';
import { emptyFolder, freePort } from '../support/server.mjs';
import { createSuite, skip } from '../support/suite.mjs';

/**
 * What only Apache does with site/.htaccess. The other suites run on PHP's own server, which does
 * not read the rules that have a condition.
 */
const BUILDS = [
  // macOS
  {
    apache: '/usr/sbin/httpd',
    modules: '/usr/libexec/apache2',
    types: '/private/etc/apache2/mime.types',
  },
  // Debian and Ubuntu
  { apache: '/usr/sbin/apache2', modules: '/usr/lib/apache2/modules', types: '/etc/mime.types' },
];
const MODULES = [
  'mpm_prefork',
  'unixd',
  'authz_core',
  'autoindex',
  'dir',
  'mime',
  'rewrite',
  'headers',
];
const found = BUILDS.find(
  ({ apache, modules }) => existsSync(apache) && existsSync(`${modules}/mod_rewrite.so`),
);
const { check, finish } = createSuite();

const libraries = globSync('api/lib/*.php', { cwd: SITE }).sort();
const pages = [
  ['/', 'index.html'],
  ['/kort/', 'kort/index.html'],
  ['/indeks/', 'indeks/index.html'],
  ['/regnskab/', 'regnskab/index.html'],
];

/** A copy of what the checks ask for, without the rule that sends everything to https. */
const copySite = folder => {
  const wanted = [
    ...['.htaccess', '404.html', 'api/stat.php', 'api/samtykke.php', 'kort/.htaccess'],
    ...libraries,
    ...pages.map(([, file]) => file),
  ];
  for (const file of wanted) cpSync(path.join(SITE, file), path.join(folder, file));
  const rules = path.join(folder, '.htaccess');
  const toHttps =
    'RewriteCond %{HTTPS} off [OR]\nRewriteCond %{HTTP_HOST} ^www\\. [NC]\n' +
    'RewriteRule ^ https://ostmedbolle.dk%{REQUEST_URI} [L,R=301]\n';
  const text = readFileSync(rules, 'utf8');
  if (text.split(toHttps).length !== 2) throw new Error('the HTTPS rule in .htaccess changed');
  writeFileSync(rules, text.replace(toHttps, ''));
};

const configuration = (folder, root, port) =>
  [
    'ServerRoot "/usr"',
    `Listen 127.0.0.1:${port}`,
    'ServerName 127.0.0.1',
    `PidFile "${folder}/httpd.pid"`,
    `DefaultRuntimeDir "${folder}"`,
    `Mutex file:${folder} default`,
    `ErrorLog "${folder}/error.log"`,
    'LogLevel warn',
    // Debian builds some of these into the server.
    ...MODULES.filter(name => existsSync(`${found.modules}/mod_${name}.so`)).map(
      name => `LoadModule ${name}_module ${found.modules}/mod_${name}.so`,
    ),
    `TypesConfig "${found.types}"`,
    `DocumentRoot "${root}"`,
    '<Directory />',
    'AllowOverride None',
    'Require all denied',
    '</Directory>',
    `<Directory "${root}">`,
    'Options FollowSymLinks Indexes',
    'AllowOverride All',
    'Require all granted',
    '</Directory>',
    'DirectoryIndex index.html',
    '',
  ].join('\n');

const startApache = async () => {
  const folder = emptyFolder('apache');
  const root = path.join(folder, 'site');
  mkdirSync(root);
  copySite(root);
  const port = await freePort();
  const file = path.join(folder, 'httpd.conf');
  writeFileSync(file, configuration(folder, root, port));
  const server = spawn(found.apache, ['-f', file, '-DFOREGROUND'], {
    stdio: 'ignore',
    detached: true,
  });
  process.on('exit', () => {
    if (server.exitCode === null) process.kill(-server.pid);
  });
  const address = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    if (await fetch(address, { method: 'HEAD' }).catch(() => null)) return address;
    await sleep(50);
  }
  const log = path.join(folder, 'error.log');
  const said = spawnSync(found.apache, ['-t', '-f', file], { encoding: 'utf8' }).stderr;
  throw new Error(`Apache did not start: ${said}${existsSync(log) ? readFileSync(log) : ''}`);
};

const serverRules = async () => {
  const address = await startApache();
  const ask = (route, options) => fetch(`${address}${route}`, { redirect: 'manual', ...options });

  for (const [route, file] of pages) {
    const response = await ask(route, { headers: { 'Accept-Encoding': 'gzip, br' } });
    const body = Buffer.from(await response.arrayBuffer());
    check(
      `${route} is the static file`,
      response.status === 200 &&
        body.equals(readFileSync(path.join(SITE, file))) &&
        response.headers.has('etag') &&
        !response.headers.has('x-powered-by'),
      { status: response.status, headers: [...response.headers.keys()] },
    );
  }
  for (const route of [
    '/api/',
    '/api/lib/',
    '/side.php',
    ...libraries.map(file => `/${file}`),
    '/api/lib/http.php/x',
    '/api/stat.php/x',
    '/api/samtykke.php/x',
  ]) {
    const { status } = await ask(route);
    check(`${route} is forbidden`, status === 403, status);
  }
  const posted = await ask('/api/lib/statistics.php', { method: 'POST' });
  check('POST to the counting code is 405', posted.status === 405, posted.status);
  const moved = await ask('/pitch/');
  check(
    'the old address of the deck leads to the front page',
    moved.status === 302 && moved.headers.get('location') === 'https://ostmedbolle.dk/',
    { status: moved.status, to: moved.headers.get('location') },
  );
  finish();
};

if (found) await serverRules();
else await skip('server rules', 'needs Apache with mod_rewrite, as macOS or Ubuntu has it');
