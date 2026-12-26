import { spawn } from 'node:child_process';
import { cpSync, existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { SITE } from '../support/paths.mjs';
import { emptyFolder, freePort } from '../support/server.mjs';
import { createSuite } from '../support/suite.mjs';

/**
 * What only Apache does with site/.htaccess. The other suites run on PHP's own server, which does
 * not read the rules that have a condition.
 */
const APACHE = '/usr/sbin/httpd';
const MODULES = '/usr/libexec/apache2';
const { check, finish } = createSuite();

if (!existsSync(APACHE) || !existsSync(path.join(MODULES, 'mod_rewrite.so'))) {
  console.log(`server rules skipped: this suite needs Apache as macOS has it (${APACHE})`);
  process.exit(0);
}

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
    ...['mpm_prefork', 'unixd', 'authz_core', 'autoindex', 'dir', 'mime', 'rewrite', 'headers'].map(
      name => `LoadModule ${name}_module ${MODULES}/mod_${name}.so`,
    ),
    'TypesConfig "/private/etc/apache2/mime.types"',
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
  const server = spawn(APACHE, ['-f', file, '-DFOREGROUND'], { stdio: 'ignore', detached: true });
  process.on('exit', () => {
    if (server.exitCode === null) process.kill(-server.pid);
  });
  const address = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    if (await fetch(address, { method: 'HEAD' }).catch(() => null)) return address;
    await sleep(50);
  }
  throw new Error(`Apache did not start, see ${folder}/error.log`);
};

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
finish();
