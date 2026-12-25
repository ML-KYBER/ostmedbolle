import path from 'node:path';
import { chromium, webkit, devices } from '../../support/browsers.mjs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8791').replace(/\/+$/, '');
const ONLY = process.argv[3] || '';
const AT_ONCE = 3;
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const { defaultBrowserType: _, ...PHONE } = devices['iPhone 14'];
const OSTERBRO = { latitude: 55.7095, longitude: 12.575 };
const GPU = { args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] };
const ENGINES = { Chromium: () => chromium.launch(GPU), WebKit: () => webkit.launch() };
const SCORES = { bisgaard: [7, 4.9], 'hart-osterbro': [12, 5.3], 'bager-bosse': [2, null] };

let ok = 0,
  fail = 0;
const check = (name, pass, detail = '') => {
  if (pass) ok++;
  else {
    fail++;
    console.log('FAIL', name, typeof detail === 'string' ? detail : JSON.stringify(detail));
  }
};

const until = async (page, test, arg, timeout = 15000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await page.evaluate(test, arg).catch(() => false)) return true;
    await page.waitForTimeout(50);
  }
  return false;
};

const settled = page =>
  page.evaluate(async () => {
    const { map } = await import('/kort/js/map/map.js');
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
      end = performance.now() + 15000;
    let calm = 0;
    while (calm < 4 && performance.now() < end) {
      calm = map.isMoving() || !map.areTilesLoaded() || !map.loaded() ? 0 : calm + 1;
      await wait(60);
    }
  });

const open = async (
  browser,
  options,
  { hash = '', stored = {}, scores = SCORES, place = OSTERBRO } = {},
) => {
  const context = await browser.newContext({
    serviceWorkers: 'block',
    locale: 'da-DK',
    timezoneId: 'Europe/Copenhagen',
    geolocation: place,
    permissions: ['geolocation'],
    ...options,
  });
  await context.addInitScript(stored => {
    localStorage.setItem('bmo-rum', '1');
    localStorage.setItem('bmo-by', '1');
    localStorage.setItem('bmo-samtykke', JSON.stringify({ v: 1, valg: 'nej', tid: Date.now() }));
    if (!sessionStorage.getItem('__seed')) {
      sessionStorage.setItem('__seed', '1');
      for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value);
    }
    document.addEventListener('securitypolicyviolation', e =>
      console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`),
    );
  }, stored);
  const page = await context.newPage();
  page.problems = [];
  page.fetched = [];
  page.on('console', m => {
    const text = m.text();
    const isTrouble = m.type() === 'error' || /could not be loaded/.test(text);
    if (isTrouble && !page.expectsTrouble && !/apply a stylesheet/.test(text))
      page.problems.push(text.slice(0, 200));
  });
  page.on('pageerror', e => page.problems.push(e.message.slice(0, 200)));
  page.on('request', r => page.fetched.push(r.url()));
  if (scores)
    await page.route('**/api/bedom.php', route =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { steder: scores, fra: 5 } })
        : route.continue(),
    );
  await page.goto(`${BASE}/kort/${hash}`);
  await page.waitForSelector('html.klar', { timeout: 30000 });
  await settled(page);
  return page;
};

const facts = page =>
  page.evaluate(async () => {
    const [{ map }, { unvisited }, { steder }, { state }] = await Promise.all(
      ['map/map', 'places/unvisited', 'places/place-data', 'core/state'].map(
        name => import(`/kort/js/${name}.js`),
      ),
    );
    const shown = map.getLayer('flere')
      ? map.queryRenderedFeatures({ layers: ['flere'] }).map(({ properties }) => properties.i)
      : [];
    const source = map.getSource('flere')?.serialize().data.features ?? [];
    return {
      on: unvisited.on,
      stored: localStorage.getItem('bmo-kort-lag'),
      loaded: unvisited.places.length,
      drawn: source.length,
      shown: new Set(shown).size,
      title: document.querySelector('.tal').textContent,
      reviewed: steder.length,
      zoom: map.getZoom(),
      view: state.view,
      place: state.activePlace,
      unvisited: state.unvisited?.slug ?? null,
      hash: location.hash,
      wide: document.documentElement.scrollWidth > innerWidth,
    };
  });

const flip = async (page, isPhone) => {
  const act = selector => (isPhone ? page.locator(selector).tap() : page.locator(selector).click());
  await act('#verden');
  await page.waitForSelector('.hop.ind');
  await page.waitForTimeout(300);
  await act('.hop-skift');
  await page.waitForSelector('.hop', { state: 'hidden' });
  await settled(page);
};

const jumpTo = async (page, center, zoom) => {
  await page.evaluate(
    async ({ center, zoom }) => {
      const { map } = await import('/kort/js/map/map.js');
      map.jumpTo({ center, zoom });
    },
    { center, zoom },
  );
  await settled(page);
};

const openPlace = (page, slug) =>
  page.evaluate(async slug => {
    const [{ loadUnvisited }, { openUnvisited }] = await Promise.all([
      import('/kort/js/places/unvisited.js'),
      import('/kort/js/places/unvisited-card.js'),
    ]);
    const places = await loadUnvisited();
    openUnvisited(
      places.find(place => place.slug === slug),
      false,
    );
  }, slug);

const pinOf = (page, slug) =>
  page.evaluate(async slug => {
    const { map } = await import('/kort/js/map/map.js');
    const { unvisited } = await import('/kort/js/places/unvisited.js');
    const place = unvisited.places.find(one => one.slug === slug);
    const { x, y } = map.project([place.lon, place.lat]);
    const feature = map
      .getSource('flere')
      .serialize()
      .data.features.find(({ properties }) => properties.i === place.id);
    return { x, y, score: feature?.properties.s ?? null };
  }, slug);

const visible = (page, selector) => page.locator(`#sted ${selector}:visible`).first();

const theSwitch = async (label, launch, options) => {
  const browser = await launch(),
    isPhone = options === PHONE,
    page = await open(browser, options);
  const before = await facts(page);
  check(
    `${label}: off from the start, and nothing is fetched`,
    !before.on &&
      !before.drawn &&
      !before.stored &&
      !page.fetched.some(url => /\/flere\.js/.test(url)),
    before,
  );
  await (isPhone ? page.locator('#verden').tap() : page.locator('#verden').click());
  await page.waitForSelector('.hop.ind');
  await until(page, () => /\d/.test(document.querySelector('.hop-skift small').textContent));
  const menu = await page.evaluate(() => {
    const choice = document.querySelector('.hop-skift');
    return {
      role: choice.getAttribute('role'),
      checked: choice.getAttribute('aria-checked'),
      text: choice.textContent,
      first: document.querySelector('.hop-valg') === choice,
      titles: [...document.querySelectorAll('.hop-titel')].map(one => one.textContent),
    };
  });
  const { loaded } = await facts(page);
  check(
    `${label}: the globe menu starts with the switch, off`,
    menu.role === 'switch' &&
      menu.checked === 'false' &&
      menu.first &&
      menu.text === `Flere bagerier${loaded} steder uden BMO-score` &&
      menu.titles.join() === 'Vis på kortet,Hop til',
    menu,
  );
  await page.keyboard.press('Escape');
  await page.waitForSelector('.hop', { state: 'hidden' });
  await flip(page, isPhone);
  await until(page, async () => {
    const { map } = await import('/kort/js/map/map.js');
    return map.queryRenderedFeatures({ layers: ['flere'] }).length > 0;
  });
  let now = await facts(page);
  check(
    `${label}: on, the pale buns are there and close enough to see`,
    now.on && now.drawn === now.loaded && now.shown > 0 && now.zoom >= 12.5,
    now,
  );
  check(`${label}: remembered under one key`, now.stored === '"flere"', now.stored);
  check(
    `${label}: BMO's own numbers have not moved`,
    now.title === before.title && now.reviewed === before.reviewed,
    [before.title, now.title],
  );
  await page.reload();
  await page.waitForSelector('html.klar', { timeout: 30000 });
  await until(
    page,
    async () => (await import('/kort/js/places/unvisited.js')).unvisited.places.length,
  );
  await settled(page);
  now = await facts(page);
  check(`${label}: still on after a reload`, now.on && now.drawn === now.loaded, now);
  check(
    `${label}: no bar of its own and nothing wider than the screen`,
    !now.wide && !now.view,
    now,
  );
  await flip(page, isPhone);
  now = await facts(page);
  check(
    `${label}: off again, and nothing is left behind`,
    !now.on && !now.drawn && now.stored === null,
    now,
  );
  check(`${label}: no errors`, !page.problems.length, page.problems);
  await browser.close();
};

const pins = async (label, launch, options) => {
  const browser = await launch(),
    page = await open(browser, options, { stored: { 'bmo-kort-lag': '"flere"' } });
  await until(
    page,
    async () => (await import('/kort/js/places/unvisited.js')).unvisited.places.length,
  );
  const order = await page.evaluate(async () => {
    const { map } = await import('/kort/js/map/map.js');
    const layers = map.getStyle().layers.map(({ id }) => id);
    return ['flere', 'flere-valgt', 'boller', 'bunker', 'valgt'].map(id => layers.indexOf(id));
  });
  check(
    `${label}: pale buns are drawn under all of BMO's`,
    order[0] >= 0 && order.slice(2).every(place => place > order[0]),
    order,
  );
  for (const [name, centre] of [
    ['Østerbro', [12.5745, 55.706]],
    ['Indre by', [12.578, 55.6795]],
    ['Vesterbro', [12.55, 55.669]],
  ])
    for (const zoom of [12.5, 14, 16]) {
      await jumpTo(page, centre, zoom);
      const found = await page.evaluate(async () => {
        const { map } = await import('/kort/js/map/map.js');
        const { steder } = await import('/kort/js/places/place-data.js');
        const inView = map.getBounds();
        const covered = [];
        for (const place of steder) {
          if (!inView.contains([place.lon, place.lat])) continue;
          const point = map.project([place.lon, place.lat]);
          const [top] = map.queryRenderedFeatures([point.x, point.y - 4], {
            layers: ['boller', 'bunker', 'flere'],
          });
          if (top?.layer.id === 'flere') covered.push(place.slug);
        }
        return { covered, pale: map.queryRenderedFeatures({ layers: ['flere'] }).length };
      });
      check(
        `${label}: ${name} at zoom ${zoom}, no pale bun lies over one of BMO's`,
        !found.covered.length && (found.pale > 0 || zoom === 16),
        found,
      );
    }
  await jumpTo(page, [12.571, 55.7105], 12.2);
  const far = await facts(page);
  check(`${label}: further out they are away`, far.shown === 0, far);
  await jumpTo(page, [12.571, 55.7105], 14.4);
  const pin = await pinOf(page, 'ehlers-bageri');
  await (options === PHONE
    ? page.touchscreen.tap(pin.x, pin.y - 6)
    : page.mouse.click(pin.x, pin.y - 6));
  check(
    `${label}: a tap on a pale bun opens its card`,
    await until(
      page,
      () =>
        document.querySelector('#sted.ind h2')?.textContent === 'Ehlers Bageri' &&
        location.hash === '#ehlers-bageri',
    ),
  );
  const scored = await pinOf(page, 'bisgaard'),
    few = await pinOf(page, 'bager-bosse');
  check(
    `${label}: Folkets score is on the pin from five ratings, not before`,
    scored.score === '4,9' && few.score === '',
    [scored, few],
  );
  for (const [view, open, shut] of [
    ['Tidsmaskinen', 'openTimeMachine', 'closePanel'],
    ['Spørg bollen', 'openAsk', 'closePanel'],
  ]) {
    const seen = await page.evaluate(
      async ({ open, shut }) => {
        const { actions } = await import('/kort/js/core/state.js');
        const { map } = await import('/kort/js/map/map.js');
        const look = () => map.getLayoutProperty('flere', 'visibility') ?? 'visible';
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        await actions[open]?.();
        await wait(900);
        const during = look();
        actions[shut]();
        await wait(900);
        return { known: Boolean(actions[open]), during, after: look() };
      },
      { open, shut },
    );
    check(
      `${label}: ${view} has the map to itself, and they come back`,
      seen.known && seen.during === 'none' && seen.after === 'visible',
      seen,
    );
  }
  check(`${label}: no errors`, !page.problems.length, page.problems);
  await browser.close();
};

const cards = async (label, launch, options) => {
  const browser = await launch(),
    page = await open(browser, options);
  const bad = await page.evaluate(async () => {
    const [{ loadUnvisited, brandOf }, { openUnvisited }, { steder }] = await Promise.all(
      ['places/unvisited', 'places/unvisited-card', 'places/place-data'].map(
        name => import(`/kort/js/${name}.js`),
      ),
    );
    const places = await loadUnvisited(),
      wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
      wrong = [];
    for (const place of places) {
      openUnvisited(place, false);
      await wait(30);
      for (const card of document.querySelectorAll('#sted .kort, #sted .ubesoegt')) {
        const text = card.textContent,
          say = problem => wrong.push(`${place.slug}: ${problem}`);
        if (/undefined|null|NaN|\[object/.test(text)) say('raw value');
        if (card.querySelector('h2').textContent !== place.navn) say('name');
        if (!/Ikke besøgt af BMO/.test(text)) say('badge');
        if (!text.replaceAll('\u00a0', ' ').includes(place.adresse)) say('address');
        if (place.st && !text.includes(place.st[0])) say('station');
        if (place.t && !card.querySelector('.aab, details, .tider')) say('hours');
        const brand = brandOf(place);
        if (brand && !text.includes(`BMO gav en anden ${brand.navn}`)) say('brand');
        if (!brand && place.kandidat && !text.includes('Skal BMO forbi?')) say('vote');
        if (!card.querySelector('.bedom-knap')) say('rate');
        if (!card.querySelector('a[href*="maps"]')) say('route');
        if (card.offsetParent && card.scrollWidth > card.clientWidth + 8) say('too wide');
      }
    }
    if (places.some(place => steder.some(({ slug }) => slug === place.slug)))
      wrong.push('a place of BMO is in the list');
    return { count: places.length, wrong };
  });
  check(`${label}: all ${bad.count} cards are whole`, bad.count > 50 && !bad.wrong.length, bad);

  await openPlace(page, 'bisgaard');
  check(
    `${label}: with the switch off only the open place is on the map, with its score`,
    await until(page, async () => {
      const { map } = await import('/kort/js/map/map.js');
      const features = map.getSource('flere').serialize().data.features;
      return features.length === 1 && features[0].properties.s === '4,9';
    }),
  );
  check(
    `${label}: the card says Folkets score`,
    /Folkets score 4,9/.test(
      await visible(page, options === PHONE ? '.kort-folk' : '.folk-linje').textContent(),
    ),
  );
  await openPlace(page, 'hart-osterbro');
  await page.waitForTimeout(400);
  await visible(page, '.pil-linje').waitFor();
  await page.locator('#sted .pil-linje:visible', { hasText: 'BMO gav en anden Hart' }).click();
  check(
    `${label}: the other branch leads to BMO's own card`,
    await until(page, async () => {
      const { activePlace } = await import('/kort/js/places/places.js');
      return activePlace()?.slug === 'hart' && !document.querySelector('#sted .kandidat-skilt');
    }),
  );
  await openPlace(page, 'bisgaard');
  await page.waitForTimeout(400);
  await page.locator('#sted .pil-linje:visible', { hasText: 'Skal BMO forbi?' }).click();
  check(
    `${label}: the vote opens on the same place`,
    await until(
      page,
      () =>
        location.hash === '#stem/bisgaard' &&
        document.querySelector('#sted h2')?.textContent === 'Bisgaard',
    ),
  );
  await page.locator('#sted .tilbage:visible').first().click();
  check(
    `${label}: and the way back is the card`,
    await until(
      page,
      () =>
        location.hash === '#bisgaard' &&
        Boolean(document.querySelector('#sted .kandidat-skilt')) &&
        document.querySelector('#sted h2').textContent === 'Bisgaard',
    ),
  );
  if (options !== PHONE) {
    await page.keyboard.press('Escape');
    await until(page, () => !document.querySelector('#sted.ind'));
    const left = await facts(page);
    check(`${label}: Esc closes the card and takes the pin`, !left.drawn && !left.view, left);
  }
  check(`${label}: no errors`, !page.problems.length, page.problems);
  await page.context().close();

  const linked = await open(browser, options, { hash: '#hart-osterbro' });
  check(
    `${label}: a link opens the card with the switch off`,
    (await until(linked, () => document.querySelector('#sted.ind h2')?.textContent === 'Hart')) &&
      !(await facts(linked)).on,
  );
  const unknown = await open(browser, options, { hash: '#findes-ikke' });
  await unknown.waitForTimeout(600);
  const nothing = await facts(unknown);
  check(
    `${label}: an unknown address opens nothing`,
    !nothing.view && !nothing.unvisited && !unknown.problems.length,
    [nothing, unknown.problems],
  );
  await browser.close();
};

const list = async (label, launch, options) => {
  const browser = await launch(),
    isPhone = options === PHONE,
    page = await open(browser, options);
  const act = selector =>
    isPhone ? page.locator(selector).first().tap() : page.locator(selector).first().click();
  await act('#liste');
  await page.waitForSelector('.liste .rad');
  const rows = () =>
    page.evaluate(() => {
      const isSeen = one => one.offsetParent !== null;
      const group = document.querySelector('.flere-gruppe');
      const all = [...document.querySelectorAll('.liste .rad')].filter(isSeen);
      return {
        own: all.filter(row => !row.matches('.bleg')).length,
        pale: all.filter(row => row.matches('.bleg')).length,
        group: Boolean(group && isSeen(group)),
        title: group?.firstChild.textContent,
        names: all.map(row => row.querySelector('b').textContent),
        kinds: all.map(row => row.matches('.bleg')),
        places: all.map(row => row.querySelector('small').textContent),
      };
    });
  const before = await rows();
  check(`${label}: switched off, the list is BMO's alone`, before.own > 100 && !before.pale, [
    before.own,
    before.pale,
  ]);
  await page.locator('.liste input').fill('hart');
  await until(page, () => {
    const seen = [...document.querySelectorAll('.flere-gruppe .rad')];
    return seen.filter(row => row.offsetParent !== null).length > 3;
  });
  let now = await rows();
  check(
    `${label}: a search finds them too, BMO's first`,
    now.group &&
      now.title === 'Ikke besøgt af BMO' &&
      !now.kinds[0] &&
      now.pale >= 7 &&
      now.names.every(name => name === 'Hart'),
    now,
  );
  await page.locator('.liste .rad.bleg:visible').first()[isPhone ? 'tap' : 'click']();
  check(
    `${label}: a row opens the pale card, with the way back to the list`,
    await until(
      page,
      () =>
        document.querySelector('#sted h2')?.textContent === 'Hart' &&
        Boolean(document.querySelector('#sted .kandidat-skilt')) &&
        Boolean(document.querySelector('#sted .tilbage')),
    ),
  );
  await act('#sted .tilbage');
  await until(page, () => document.querySelector('.liste input')?.offsetParent !== null);
  now = await rows();
  check(
    `${label}: back in the list the search is as it was`,
    (await page.locator('.liste input').inputValue()) === 'hart' && now.pale >= 7,
    now,
  );
  await page.locator('.liste input').fill('');
  await page.waitForTimeout(300);
  now = await rows();
  check(`${label}: without the search they are away again`, now.own === before.own && !now.pale, [
    now.own,
    now.pale,
  ]);
  await page.evaluate(async () => {
    const { actions } = await import('/kort/js/core/state.js');
    actions.closePanel();
  });
  await flip(page, isPhone);
  await act('#liste');
  await until(page, () => document.querySelectorAll('.flere-gruppe .rad').length > 0);
  await page.waitForTimeout(300);
  now = await rows();
  const { loaded } = await facts(page);
  check(
    `${label}: switched on they follow BMO's as a group of their own`,
    now.group &&
      now.own === before.own &&
      now.pale === loaded &&
      now.kinds.indexOf(true) === now.own &&
      now.names.slice(0, 12).join() === before.names.slice(0, 12).join(),
    [now.own, now.pale, loaded],
  );
  await page.locator('.chip', { hasText: 'Nær mig' })[isPhone ? 'tap' : 'click']();
  await until(page, () =>
    / (m|km)$/.test(document.querySelector('.liste .rad small')?.textContent ?? ''),
  );
  await page.waitForTimeout(400);
  now = await rows();
  const metres = now.places.map(text => {
    const [, value, unit] = /([\d.,]+)\s(m|km)$/.exec(text.replaceAll('\u00a0', ' ')) ?? [];
    return unit === 'km' ? parseFloat(value.replace(',', '.')) * 1000 : parseFloat(value);
  });
  const near = now.kinds.slice(0, 10);
  check(
    `${label}: Nær mig is one list by distance`,
    !now.group &&
      near.includes(true) &&
      near.includes(false) &&
      metres.slice(0, 25).every((value, i) => !i || value >= metres[i - 1]),
    [near, metres.slice(0, 12)],
  );
  check(`${label}: no errors`, !page.problems.length, page.problems);
  await browser.close();
};

const bmoOnly = async (label, launch, options) => {
  const browser = await launch(),
    page = await open(browser, options, { stored: { 'bmo-kort-lag': '"flere"' } });
  await until(
    page,
    async () => (await import('/kort/js/places/unvisited.js')).unvisited.places.length,
  );
  const picks = [];
  for (let i = 0; i < 10; i++) {
    await page.locator('#held').click();
    await page.waitForTimeout(500);
    picks.push(await facts(page));
  }
  check(
    `${label}: Overrask only ever picks a place BMO has reviewed`,
    picks.every(({ place, unvisited }) => place >= 0 && !unvisited),
    picks.map(({ place, unvisited }) => [place, unvisited]),
  );
  const loose = await page.evaluate(async () => {
    const { steder } = await import('/kort/js/places/place-data.js');
    const { unvisited } = await import('/kort/js/places/unvisited.js');
    const names = [
      'quiz/quiz-data',
      'guess/guess-logic',
      'taste/taste-logic',
      'ask/ask-logic',
      'time/time-machine',
    ];
    const sources = await Promise.all(
      names.map(name => fetch(`/kort/js/${name}.js`).then(answer => answer.text())),
    );
    return {
      knows: names.filter((_, i) => /unvisited|flere\.js/.test(sources[i])),
      mixed: steder.filter(({ slug }) => unvisited.places.some(one => one.slug === slug)).length,
    };
  });
  check(
    `${label}: the quiz, the games and Spørg bollen do not know them`,
    !loose.knows.length && !loose.mixed,
    loose,
  );
  check(`${label}: no errors`, !page.problems.length, page.problems);
  await browser.close();
};

const rating = async (label, launch, options) => {
  const browser = await launch(),
    isPhone = options === PHONE,
    slug = isPhone ? 'bager-bosse' : '180gradi',
    page = await open(browser, options, { hash: `#${slug}`, scores: null });
  await until(page, () => document.querySelector('#sted.ind h2'));
  const line = () => visible(page, isPhone ? '.kort-folk' : '.folk-linje').textContent();
  await until(page, () =>
    [...document.querySelectorAll('#sted .kort-folk, #sted .folk-linje')].some(one =>
      /bedømt|score/.test(one.textContent),
    ),
  );
  const start = await line();
  const began = Date.now();
  await visible(page, '.bedom-knap').click();
  await page.waitForSelector('form.bedom');
  for (const [part, grade] of [
    ['bolle', 5],
    ['ost', 4],
    ['smor', 3],
  ])
    await page.check(`input[name=${part}][value="${grade}"]`);
  await page.waitForTimeout(Math.max(0, 4600 - (Date.now() - began)));
  await page.click('.send');
  const thanked = await page
    .waitForSelector('#sted h2:text("Tak!")', { timeout: 30000 })
    .catch(() => null);
  const thanks = await page.evaluate(() => {
    const card = document.querySelector('#sted');
    return {
      facts: [...card.querySelectorAll('.fakta li')].map(one => one.textContent),
      buttons: [...card.querySelectorAll('.tak-knapper button')].map(one => one.textContent),
      status: card.querySelector('.status')?.textContent,
      cut: [...card.querySelectorAll('.tak-knapper button')].some(
        one => one.scrollWidth > one.clientWidth + 1,
      ),
    };
  });
  check(
    `${label}: a bakery BMO has not visited can be rated`,
    Boolean(thanked) && thanks.facts.some(text => /\d+ har bedømt/.test(text)),
    thanks,
  );
  check(
    `${label}: the thank-you card asks for a vote and says nothing BMO has not`,
    thanks.facts.includes('Vil du have BMO forbi?') &&
      !thanks.facts.some(text => /Bolle med Ost gav/.test(text)) &&
      thanks.buttons.join() === 'Stem på stedet,Ret,Tilbage til stedet,Slet min bedømmelse' &&
      !thanks.cut,
    thanks,
  );
  if (process.env.SHOTS)
    await page.screenshot({ path: path.join(process.env.SHOTS, `tak-${label}.png`) });
  await page.click('text=Tilbage til stedet');
  await page.waitForSelector('#sted .kandidat-skilt', { state: 'attached' });
  await page.waitForTimeout(500);
  check(`${label}: the card has the own score`, /Din: 4,2/.test(await line()), await line());
  const refused = await page.evaluate(async () => {
    const { browserId, submitWithProof, startChallenge } =
      await import('/kort/js/community/api.js');
    startChallenge();
    await new Promise(resolve => setTimeout(resolve, 4600));
    return submitWithProof({
      action: 'bedom',
      enhed: browserId(),
      sted: 'findes-ikke',
      k: { bolle: 5, ost: 4, smor: 3, kaffe: null, sodt: null },
      pris: null,
    }).then(
      () => 'taken',
      error => error.code || 'refused',
    );
  });
  check(`${label}: a place nobody knows is refused`, refused !== 'taken', refused);
  page.problems = page.problems.filter(text => !/status of 4\d\d/.test(text));
  await visible(page, '.bedom-knap').click();
  await page.waitForSelector('form.bedom');
  await page.locator('#sted .tilbage').first().click();
  await page.evaluate(async slug => {
    const { postJson, browserId } = await import('/kort/js/community/api.js');
    await postJson({ action: 'slet', enhed: browserId(), sted: slug });
  }, slug);
  const after = await page.evaluate(
    slug =>
      fetch('/api/bedom.php', { cache: 'no-store' })
        .then(answer => answer.json())
        .then(({ steder }) => steder[slug]?.[0] ?? 0),
    slug,
  );
  const first = /^(\d+) har/.exec(start)?.[1] ?? 0;
  check(`${label}: and deleted again`, after === +first, [start, after]);
  check(`${label}: no errors`, !page.problems.length, page.problems);
  await browser.close();
};

const keyboard = async (label, launch) => {
  const browser = await launch(),
    page = await open(browser, DESKTOP);
  await page.focus('#verden');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.hop.ind');
  await page.waitForTimeout(300);
  const focused = () =>
    page.evaluate(() => ({
      text: document.activeElement.textContent,
      id: document.activeElement.id,
      name: document.activeElement.className,
    }));
  check(`${label}: the menu starts on the switch`, /hop-skift/.test((await focused()).name), [
    await focused(),
  ]);
  await page.keyboard.press('Space');
  await until(page, async () => (await import('/kort/js/places/unvisited.js')).unvisited.on);
  await page.waitForTimeout(500);
  check(
    `${label}: Space turns it on and the menu stays, so one can hear it`,
    (await page.locator('.hop-skift').getAttribute('aria-checked')) === 'true' &&
      (await page.locator('.hop').isVisible()),
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check(`${label}: Esc gives the globe back`, (await focused()).id === 'verden', await focused());
  await settled(page);
  await page.focus('#liste');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.liste .rad');
  await page.keyboard.type('bisgaard');
  await until(page, () =>
    [...document.querySelectorAll('.flere-gruppe .rad')].some(
      row => row.offsetParent !== null && /Bisgaard/.test(row.textContent),
    ),
  );
  if (label.startsWith('WebKit')) await page.locator('.rad.bleg:visible').first().focus();
  else
    for (let i = 0; i < 40 && !/rad bleg/.test((await focused()).name); i++)
      await page.keyboard.press('Tab');
  check(`${label}: the pale row can have focus`, /rad bleg/.test((await focused()).name), [
    await focused(),
  ]);
  await page.keyboard.press('Enter');
  await until(page, () => document.querySelector('#sted h2')?.textContent === 'Bisgaard');
  await page.waitForTimeout(300);
  check(
    `${label}: the card has focus inside`,
    await page.evaluate(() => document.querySelector('#sted').contains(document.activeElement)),
    await focused(),
  );
  check(`${label}: no errors`, !page.problems.length, page.problems);
  await browser.close();
};

const sizes = async (label, launch) => {
  const browser = await launch();
  for (const [width, height, touch] of [
    [320, 568, true],
    [360, 740, true],
    [430, 932, true],
    [844, 390, true],
    [768, 1024, true],
    [1024, 700, false],
  ])
    for (const dark of [false, true]) {
      if (dark && ![320, 1024].includes(width)) continue;
      const size = `${label} ${width}x${height}${dark ? ' dark' : ''}`;
      const page = await open(
        browser,
        { viewport: { width, height }, hasTouch: touch },
        {
          hash: '#thunbergs-kreative-hjorne',
          stored: { 'bmo-kort-lag': '"flere"', ...(dark ? { 'bmo-mode': 'dark' } : {}) },
        },
      );
      await until(page, () => document.querySelector('#sted.ind h2'));
      await page.waitForTimeout(600);
      const card = await page.evaluate(() => {
        const sheet = document.querySelector('#sted'),
          box = sheet.getBoundingClientRect(),
          isSeen = one => one.offsetParent !== null;
        return {
          box: [box.left, box.top, box.right, box.bottom].map(Math.round),
          wide: document.documentElement.scrollWidth > innerWidth,
          dark: document.documentElement.classList.contains('dark'),
          cut: [...sheet.querySelectorAll('button:not(.pil-linje), a, h2, .pil-linje span, .sub')]
            .filter(isSeen)
            .filter(one => one.scrollWidth > one.clientWidth + 1 && one.clientWidth > 0)
            .filter(one => getComputedStyle(one).display !== 'inline')
            .map(one => `${one.className} ${one.textContent}`.slice(0, 60)),
          small: [...sheet.querySelectorAll('.kort-knapper > *, .pil-linje')]
            .filter(isSeen)
            .filter(one => {
              const { left, top, width, height } = one.getBoundingClientRect(),
                middle = top + height / 2;
              return [-19, 19].some(
                away =>
                  middle + away < box.bottom &&
                  middle + away > box.top &&
                  !one.contains(document.elementFromPoint(left + width / 2, middle + away)),
              );
            })
            .map(one => one.textContent.slice(0, 30)),
        };
      });
      check(
        `${size}: the card is whole and on the screen`,
        card.box[0] >= -2 &&
          card.box[1] >= 0 &&
          card.box[2] <= width + 2 &&
          card.box[3] <= height &&
          !card.wide &&
          !card.cut.length &&
          card.dark === dark,
        card,
      );
      if (touch) check(`${size}: thumbs can hit it`, !card.small.length, card.small);
      check(`${size}: no errors`, !page.problems.length, page.problems);
      await page.context().close();
    }
  await browser.close();
};

const jobs = [];
for (const [engine, launch] of Object.entries(ENGINES)) {
  const isPhone = engine === 'WebKit';
  for (const [name, job, options] of [
    ['switch computer', theSwitch, DESKTOP],
    ['switch phone', theSwitch, PHONE],
    ['pins', pins, isPhone ? PHONE : DESKTOP],
    ['cards computer', cards, DESKTOP],
    ['cards phone', cards, PHONE],
    ['list computer', list, DESKTOP],
    ['list phone', list, PHONE],
    ['bmo', bmoOnly, isPhone ? PHONE : DESKTOP],
    ['rating', rating, isPhone ? PHONE : DESKTOP],
    ['keyboard', keyboard, DESKTOP],
    ['sizes', sizes, DESKTOP],
  ])
    jobs.push([`${engine} ${name}`, job, launch, options]);
}

(async () => {
  const wanted = jobs.filter(([name]) => name.toLowerCase().includes(ONLY.toLowerCase()));
  const next = async () => {
    for (let job = wanted.shift(); job; job = wanted.shift()) {
      const [name, run, launch, options] = job;
      try {
        await run(name, launch, options);
      } catch (error) {
        check(`${name}: ran to the end`, false, String(error.message).split('\n')[0]);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, next));
  console.log(`flere_ui: ok ${ok}, fail ${fail}`);
  process.exit(fail ? 1 : 0);
})();
