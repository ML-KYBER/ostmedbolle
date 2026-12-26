import crypto from 'node:crypto';
import {
  A,
  brief,
  check,
  get,
  memberB,
  origin,
  port,
  post,
  raw,
  refused,
  request,
  routes,
  shared,
  sql,
  stale,
} from './common.mjs';

async function everyRouteKeepsItsRules() {
  check('routes: found in actions', routes.length >= 34, routes.length);
  for (const known of ['hold-retur', 'aftryk-gem', 'sikkerhed', 'logbog', 'udgiv-slut', 'ud']) {
    check(
      `routes: ${known} is in the table`,
      routes.some(r => r.h === known),
    );
  }

  for (const route of routes) {
    const { h, method, needs } = route;
    const other = method === 'GET' ? 'POST' : 'GET';
    const wrong = await request(`h=${h}`, {
      method: other,
      body: other === 'POST' ? {} : undefined,
      cookie: A,
    });
    check(`method: ${h} as ${other} is 405 metode`, refused(wrong, 405, 'metode'), brief(wrong));
    const query = `h=${h}`;
    const body = method === 'POST' ? {} : undefined;
    const noFetch = await request(query, {
      method,
      body,
      cookie: A,
      headers: { 'Sec-Fetch-Site': null },
    });
    check(
      `fetch-site: ${h} without Sec-Fetch-Site is 403`,
      refused(noFetch, 403, 'oprindelse'),
      brief(noFetch),
    );
    const cross = await request(query, {
      method,
      body,
      cookie: A,
      headers: { 'Sec-Fetch-Site': 'cross-site' },
    });
    check(`fetch-site: ${h} cross-site is 403`, refused(cross, 403, 'oprindelse'), brief(cross));
    const sameSite = await request(query, {
      method,
      body,
      cookie: A,
      headers: { 'Sec-Fetch-Site': 'same-site' },
    });
    check(
      `fetch-site: ${h} same-site is 403`,
      refused(sameSite, 403, 'oprindelse'),
      brief(sameSite),
    );
    const none = await request(query, {
      method,
      body,
      cookie: A,
      headers: { 'Sec-Fetch-Site': 'none' },
    });
    check(
      `fetch-site: ${h} none (typed address) is 403`,
      refused(none, 403, 'oprindelse'),
      brief(none),
    );
    if (method === 'POST') {
      for (const bad of [
        'https://evil.example',
        `${origin}.evil.example`,
        'null',
        `http://127.0.0.1:${port}`,
        `${origin}/`,
      ]) {
        const r = await request(query, { method, body, cookie: A, headers: { Origin: bad } });
        check(`origin: ${h} with Origin ${bad} is 403`, refused(r, 403, 'oprindelse'), brief(r));
      }
      const noOrigin = await request(query, { method, body, cookie: A, headers: { Origin: null } });
      check(
        `origin: ${h} without Origin is 403`,
        refused(noOrigin, 403, 'oprindelse'),
        brief(noOrigin),
      );
      const form = await request(query, {
        method,
        rawBody: 'a=1',
        cookie: A,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      check(`type: ${h} as a form post is 415`, refused(form, 415, 'type'), brief(form));
      const plain = await request(query, {
        method,
        rawBody: '{}',
        cookie: A,
        headers: { 'Content-Type': 'text/plain' },
      });
      check(`type: ${h} as text/plain is 415`, refused(plain, 415, 'type'), brief(plain));
    }
    if (needs) {
      for (const [label, cookie] of [
        ['no cookie', null],
        ['a made-up cookie', crypto.randomBytes(32).toString('base64url')],
        ['a cookie with quotes', `"${crypto.randomBytes(8).toString('hex')}'--`],
      ]) {
        const r = await request(query, { method, body, cookie });
        check(`session: ${h} with ${label} is 401 ind`, refused(r, 401, 'ind'), brief(r));
      }
    }
    if (needs === 'stepup') {
      const r = await request(query, { method, body: {}, cookie: stale });
      check(
        `step-up: ${h} with a Face ID 400 s old is 403 trin`,
        refused(r, 403, 'trin'),
        brief(r),
      );
    }
  }
}

async function nothingCanBeOverridden() {
  shared.before = sql('SELECT COUNT(*) AS n FROM sted')[0].n;
  for (const [label, headers, method] of [
    ['X-HTTP-Method-Override POST on GET', { 'X-HTTP-Method-Override': 'POST' }, 'GET'],
    ['X-HTTP-Method POST on GET', { 'X-HTTP-Method': 'POST' }, 'GET'],
    ['X-Method-Override POST on GET', { 'X-Method-Override': 'POST' }, 'GET'],
  ]) {
    const r = await request('h=sted-gem', { method, cookie: A, headers });
    check(`override: ${label} still 405`, refused(r, 405, 'metode'), brief(r));
  }
  const queryOverride = await request('h=sted-gem&_method=POST', { cookie: A });
  check(
    'override: _method=POST in the query still 405',
    refused(queryOverride, 405, 'metode'),
    brief(queryOverride),
  );
  const overridePost = await request('h=steder', {
    method: 'POST',
    body: {},
    cookie: A,
    headers: { 'X-HTTP-Method-Override': 'GET' },
  });
  check(
    'override: POST steder with override GET still 405',
    refused(overridePost, 405, 'metode'),
    brief(overridePost),
  );
  for (const verb of ['PUT', 'DELETE', 'PATCH', 'OPTIONS', 'TRACE']) {
    const r = await request('h=sted-gem', { method: verb, cookie: A, headers: { Origin: origin } });
    check(`override: ${verb} on api.php is refused`, r.status === 405 || r.status === 0, brief(r));
  }
  check(
    'override: nothing was written',
    sql('SELECT COUNT(*) AS n FROM sted')[0].n === shared.before,
  );
}

export async function wrongMethodAndOrigin() {
  await everyRouteKeepsItsRules();
  await nothingCanBeOverridden();
}

async function strangePathsAreRefused() {
  for (const h of [
    '../start',
    '..%2Fstart',
    'HJEM',
    'hjem%00',
    'hjem%0a',
    'hjem/',
    '%2e%2e',
    'start.php',
    'a',
    'x'.repeat(25),
    'hj%D0%B5m',
    'test-ind',
    'test-session',
    '',
  ]) {
    const r = await request(`h=${h}`, { cookie: A });
    check(`path: h=${h.slice(0, 30)} is 404 mangler`, refused(r, 404, 'mangler'), brief(r));
  }
  const arrayH = await request('h[]=hjem', { cookie: A });
  check('path: h[]=hjem is 404 mangler', refused(arrayH, 404, 'mangler'), brief(arrayH));
  for (const format of [
    '../../app/config.php',
    '..%2F..%2Fapp%2Fconfig',
    'csv%00.php',
    'CSV',
    'csv/../json',
    'json%0a',
    '/etc/passwd',
    'php://filter/resource=index',
  ]) {
    const r = await get('eksport', `format=${format}`);
    check(
      `path: eksport format=${format} is 422 format`,
      refused(r, 422, 'ugyldig', 'format'),
      brief(r),
    );
  }
  const arrayFormat = await get('eksport', 'format[]=csv');
  check(
    'path: eksport format[]=csv is refused',
    arrayFormat.status === 422 || arrayFormat.status === 400,
    brief(arrayFormat),
  );
  for (const target of [
    '/app/config.php',
    '/../app/start.php',
    '/api.php/../../app/config.php',
    '/.htaccess',
    '/.git/config',
    '/studio_admin.php',
    '/index.php',
    '/api.php/x',
    '/assets/../../app/config.php',
    '/%2e%2e/app/config.php',
    '/assets/map/tiles/../../../../site/api/steder.json',
  ]) {
    const r = await raw(target, { headers: { 'Sec-Fetch-Site': 'same-origin' } });
    check(
      `path: GET ${target} is refused`,
      [403, 404, 400].includes(r.status) && !/<\?php|declare\(strict/.test(r.text),
      brief(r),
    );
  }

  const big = await post('sted-gem', { sted: { navn: 'x'.repeat(70000) } });
  check('format: a body of 70 kB is 413 stor', refused(big, 413, 'stor'), brief(big));
}

async function deepAndHugeBodiesAreRefused() {
  let deep = {};
  for (let i = 0; i < 9; i++) deep = { a: deep };
  const tooDeep = await post('kladde-gem', deep);
  check('format: 9 levels deep is 400 format', refused(tooDeep, 400, 'format'), brief(tooDeep));
  for (const [label, rawBody] of [
    ['a JSON array', '[1,2]'],
    ['a JSON string', '"x"'],
    ['broken JSON', '{"sted":'],
    ['an empty body', ''],
    [
      'invalid UTF-8',
      Buffer.concat([
        Buffer.from('{"sted":{"navn":"'),
        Buffer.from([0xff, 0xfe, 0xc3]),
        Buffer.from('","by":"Testby","lat":55.6,"lon":12.5,"bun":3}}'),
      ]),
    ],
    [
      'an overlong UTF-8 slash',
      Buffer.concat([
        Buffer.from('{"sted":{"navn":"a'),
        Buffer.from([0xc0, 0xaf]),
        Buffer.from('","by":"Testby","lat":55.6,"lon":12.5,"bun":3}}'),
      ]),
    ],
    [
      'a lone surrogate escape',
      '{"sted":{"navn":"\\ud800","by":"Testby","lat":55.6,"lon":12.5,"bun":3}}',
    ],
  ]) {
    const r = await request('h=sted-gem', { method: 'POST', rawBody, cookie: A });
    check(`format: ${label} is refused`, r.status === 400 || r.status === 422, brief(r));
  }
  check(
    'format: nothing was written',
    sql('SELECT COUNT(*) AS n FROM sted')[0].n === shared.before,
  );

  shared.base = { navn: 'Angreb sted', by: 'Testby', lat: 55.68, lon: 12.57, bun: 3 };
  const extra = await post('sted-gem', {
    sted: {
      ...shared.base,
      rev: 99,
      skjult: 1,
      udgivet: 1999999999,
      medlem: memberB.medlem,
      slettet: 1,
      slug: 'kapret',
      oprettet: 1,
    },
    medlem: memberB.medlem,
  });
  check(
    'extra: sted-gem with rev, skjult, udgivet, medlem, slettet creates a plain place',
    extra.status === 200 && extra.json?.ok === true,
    brief(extra),
  );
  shared.placeId = extra.json?.sted?.id;
  const placeRead = await get('sted', `id=${shared.placeId}`);
  shared.s = placeRead.json?.sted ?? {};
  check(
    'extra: skjult ignored',
    shared.s.skjult === false || shared.s.skjult === 0,
    shared.s.skjult,
  );
}

export async function wrongPathAndFormat() {
  await strangePathsAreRefused();
  await deepAndHugeBodiesAreRefused();
}
