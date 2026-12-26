import { createHash } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { startStudio } from '../support/studio-server.mjs';
import { createStudioSuite } from '../support/studio-suite.mjs';

const { check, finish } = createStudioSuite();

let secureBase = true;

function send(base, method, rawPath, headers = {}, body = null) {
  const url = new URL(base);
  const transport = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const request = transport.request(
      {
        host: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: rawPath,
        method,
        headers: { 'user-agent': 'bollekort-build/1.0', ...headers },
        agent: false,
      },
      response => {
        const chunks = [];
        response.on('data', chunk => chunks.push(chunk));
        response.on('end', () =>
          resolve({
            status: response.statusCode,
            headers: response.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
      },
    );
    request.setTimeout(15000, () => request.destroy(new Error('timeout')));
    request.on('error', reject);
    request.end(body);
  });
}

function expectedPolicy(importMapHash) {
  return [
    "default-src 'none'",
    `script-src 'self' 'sha256-${importMapHash}'`,
    "style-src 'self'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
    "require-trusted-types-for 'script'",
    'trusted-types studio',
  ]
    .filter(part => secureBase || part !== 'upgrade-insecure-requests')
    .join('; ');
}

const fixedHeaders = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-embedder-policy': 'require-corp',
  'cross-origin-resource-policy': 'same-origin',
  'origin-agent-cluster': '?1',
  'x-permitted-cross-domain-policies': 'none',
  'x-robots-tag': 'noindex, nofollow, noarchive',
  'cache-control': 'no-store',
};

const allowedFeatures = [
  'publickey-credentials-create',
  'publickey-credentials-get',
  'clipboard-write',
  'web-share',
];

function checkHeaders(label, headers, importMapHash) {
  for (const [name, value] of Object.entries(fixedHeaders)) {
    check(`${label} ${name}`, headers[name] === value, String(headers[name]));
  }
  check(
    `${label} content-security-policy`,
    headers['content-security-policy'] === expectedPolicy(importMapHash),
    String(headers['content-security-policy']),
  );
  check(
    `${label} x-powered-by unset`,
    headers['x-powered-by'] === undefined,
    String(headers['x-powered-by']),
  );
  const policy = headers['permissions-policy'] || '';
  const directives = policy
    .split(',')
    .map(part => part.trim())
    .filter(Boolean);
  const parsed = new Map(directives.map(part => part.split('=')));
  check(`${label} permissions-policy present`, directives.length > 10, policy);
  for (const feature of allowedFeatures) {
    check(
      `${label} permissions-policy ${feature}`,
      parsed.get(feature) === '(self)',
      String(parsed.get(feature)),
    );
  }
  const loose = [...parsed].filter(
    ([name, value]) => !allowedFeatures.includes(name) && value !== '()',
  );
  check(
    `${label} permissions-policy everything else off`,
    loose.length === 0,
    JSON.stringify(loose),
  );
}

async function run(base) {
  const secure = new URL(base).protocol === 'https:';
  secureBase = secure;
  const refused = (status, expected) =>
    status === expected || (secure && (status === 455 || status === 404));
  const same = { 'sec-fetch-site': 'same-origin' };

  const index = await send(base, 'GET', '/');
  const importMap = index.body.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  check('index has an import map', Boolean(importMap));
  const importMapHash = importMap ? createHash('sha256').update(importMap[1]).digest('base64') : '';
  check('index has no placeholder', !/IMPORTMAP_|PLACEHOLDER/.test(index.body));

  checkHeaders('/', index.headers, importMapHash);
  checkHeaders(
    '/assets/css/base.css',
    (await send(base, 'GET', '/assets/css/base.css')).headers,
    importMapHash,
  );
  checkHeaders(
    '/api.php',
    (await send(base, 'GET', '/api.php?h=puls', same)).headers,
    importMapHash,
  );
  checkHeaders('403', (await send(base, 'GET', '/x.php')).headers, importMapHash);
  checkHeaders('405', (await send(base, 'PUT', '/')).headers, importMapHash);

  const allowed = [
    '/',
    '/index.html',
    '/manifest.webmanifest',
    '/.well-known/security.txt',
    '/assets/css/base.css',
    '/assets/app.js',
    '/assets/js/core/theme-early.js',
    '/assets/fonts/dm-sans.woff2',
    '/assets/art/bmo-logo.webp',
  ];
  for (const url of allowed) {
    const get = await send(base, 'GET', url);
    check(`GET ${url} is 200`, get.status === 200, String(get.status));
    const head = await send(base, 'HEAD', url);
    check(`HEAD ${url} is 200`, head.status === 200, String(head.status));
  }

  const api = await send(base, 'GET', '/api.php?h=puls', same);
  const apiType = String(api.headers['content-type'] || '');
  check(
    'GET /api.php reaches the API',
    api.status === 200 || apiType.includes('json'),
    `${api.status} ${apiType}`,
  );
  const apiPost = await send(
    base,
    'POST',
    '/api.php?h=puls',
    { ...same, origin: new URL(base).origin, 'content-type': 'application/json' },
    '{}',
  );
  const postType = String(apiPost.headers['content-type'] || '');
  check(
    'POST /api.php reaches the API',
    apiPost.status === 200 || postType.includes('json'),
    `${apiPost.status} ${postType}`,
  );

  const denied = [
    '/.htaccess',
    '/api.php.bak',
    '/assets/../api.php',
    '/x.php',
    '/app/start.php',
    '/studio_admin.php',
    '/assets/.hidden',
    '/assets/x.php',
    '/.git/config',
    '/data/studio/studio.sqlite',
  ];
  for (const url of denied) {
    const response = await send(base, 'GET', url);
    check(`GET ${url} is 403`, refused(response.status, 403), String(response.status));
  }

  for (const method of ['PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    for (const url of ['/', '/api.php']) {
      const response = await send(base, method, url);
      check(`${method} ${url} is 405`, refused(response.status, 405), String(response.status));
    }
  }
  for (const url of ['/', '/assets/css/base.css', '/manifest.webmanifest']) {
    const response = await send(base, 'POST', url, {}, '{}');
    check(`POST ${url} is 405`, refused(response.status, 405), String(response.status));
  }

  if (secure) {
    const insecure = new URL(base);
    insecure.protocol = 'http:';
    insecure.port = '';
    const response = await send(insecure.origin, 'GET', '/assets/css/base.css?x=1');
    check(
      'http goes to https',
      response.status === 301 && String(response.headers.location).startsWith('https://'),
      `${response.status} ${response.headers.location}`,
    );
  }
}

const argument = process.argv[2] || process.env.STUDIO_BASE;
let server = null;
let base = argument;
try {
  if (!base) {
    server = await startStudio();
    base = server.base;
  }
  await run(base.replace(/\/$/, ''));
} catch (error) {
  check('the suite runs to the end', false, error.message);
} finally {
  if (server) server.stop();
}
finish();
