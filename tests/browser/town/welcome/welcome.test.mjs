import { setTimeout as sleep } from 'node:timers/promises';
import { comesTrue } from '../../../support/comes-true.mjs';
import { chromium, webkit, devices } from '../../../support/browsers.mjs';
import { entrance } from './entrance.mjs';
import { walk } from './first-visit.mjs';
import {
  BASE,
  check,
  finish,
  desk,
  shoot,
  open,
  done,
  visit,
  cls,
  waitCls,
  stored,
  townShown,
  begin,
  answer,
  choose,
  heraldSpeaks,
} from './common.mjs';

const phoneOptions = { ...devices['iPhone 13'] };

const answeredInTheCard = async (page, tag, how, valg) => {
  await waitCls(page, 'velk-rejs', true, 8000).catch(() => {});
  const thanks = await page
    .waitForFunction(
      () =>
        /Tak\. Så tæller|Helt i orden/.test(
          document.querySelector('.dialogue-tekst')?.textContent ?? '',
        ),
      null,
      { timeout: 8000 },
    )
    .then(() => true)
    .catch(() => false);
  check(`${tag} ${how}: the answer given in the card closes the box with thanks`, thanks);
  const saved = await stored(page, 'bmo-samtykke');
  check(`${tag} ${how}: stored ${valg}`, new RegExp(`"valg":"${valg}"`).test(saved ?? ''), saved);
  await sleep(1200);
};

const boxComesBack = async (page, tag, how, phone) => {
  const back = await page
    .waitForFunction(
      () => {
        const box = document.querySelector('.dialogue');
        return box && !box.classList.contains('vent') && !box.inert;
      },
      null,
      { timeout: 4000 },
    )
    .then(() => true)
    .catch(() => false);
  check(`${tag} ${how}: the box is back and answerable`, back);
  const down = await page.evaluate(
    () => !document.querySelector('.vp-bom')?.classList.contains('oppe'),
  );
  check(`${tag} ${how}: the barrier is still down`, down);
  check(`${tag} ${how}: nothing stored`, (await stored(page, 'bmo-samtykke')) === null);
  if (back) {
    await sleep(400);
    await answer(page, 'nej', phone).catch(() => {});
    await waitCls(page, 'velk-rejs', true, 8000).catch(() => {});
    check(
      `${tag} ${how}: Nej tak lets him in`,
      /"valg":"nej"/.test((await stored(page, 'bmo-samtykke')) ?? ''),
    );
  }
};

const policyAtGate = async (browser, tag, options, phone, how) => {
  const page = await open(browser, options);
  await visit(page);
  await sleep(3200);
  await begin(page, 'button', phone);
  await waitCls(page, 'velk-port');
  await page.waitForSelector('.dialogue-knap');
  await sleep(2600);
  const more = page.locator('.dialogue-mere');
  await more[phone ? 'tap' : 'click']();
  await page.waitForFunction(
    () => document.querySelector('#privat-statistik')?.checkVisibility(),
    null,
    {
      timeout: 5000,
    },
  );
  await sleep(1200);
  const aside = await page.evaluate(() => {
    const box = document.querySelector('.dialogue');
    return box.classList.contains('vent') && box.inert;
  });
  check(`${tag} ${how}: the box steps aside while the policy is open`, aside);
  const [kind, valg] = how.split('-');
  const tapOn = selector => page.locator(selector)[phone ? 'tap' : 'click']();
  if (kind === 'answer') {
    await tapOn(`#cookies-valg [data-valg=${valg}]`);
    await sleep(300);
  }
  if (kind === 'esc' || kind === 'answer') await page.keyboard.press('Escape');
  else if (kind === 'back') await tapOn('.retur');
  else if (kind === 'outside') await page.mouse.click(8, 8);
  if (kind === 'answer') await answeredInTheCard(page, tag, how, valg);
  else await boxComesBack(page, tag, how, phone);
  await done(page);
};

const firstPaint = async (engine, tag, options) => {
  const page = await open(engine, options);
  await page.context().route(/\/assets\/js\/town\/welcome\.js/, async route => {
    await sleep(2500);
    await route.continue();
  });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  const first = await page.evaluate(() => {
    const style = selector => getComputedStyle(document.querySelector(selector));
    const logo = document.querySelector('main > .logo').getBoundingClientRect();
    return {
      velkomst: document.documentElement.classList.contains('velkomst'),
      jord: style('.gade-jord').opacity,
      walker: style('.bollenaut').opacity,
      arrow: style('.gade-pil.hoejre').visibility,
      hint: style('.gade > p').visibility,
      strip: style('.univers-kort').visibility,
      shown: style('#velkomst').display,
      logo: logo.width,
      centre: logo.left + logo.width / 2 - innerWidth / 2,
      w: innerWidth,
      run: Boolean(document.querySelector('.velk-b')),
    };
  });
  await shoot(page, `firstpaint-${tag}`);
  check(
    `${tag} first paint is the welcome, before any module`,
    first.velkomst &&
      !first.run &&
      first.jord === '0' &&
      first.walker === '0' &&
      first.arrow === 'hidden' &&
      first.hint === 'hidden' &&
      first.strip === 'hidden' &&
      first.shown === 'flex' &&
      first.logo > 120 &&
      Math.abs(first.centre) < 3,
    JSON.stringify(first),
  );
  await page.context().close();
};

const privacySignal = async browser => {
  const page = await open(browser, { viewport: { width: 1440, height: 900 } });
  await page.context().addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true });
  });
  await visit(page);
  await sleep(3200);
  await page.keyboard.press('Enter');
  await waitCls(page, 'velk-port');
  const lifted = await page
    .waitForFunction(
      () => document.querySelector('.vp-bom.oppe') || !document.querySelector('.vp-bom'),
      null,
      { timeout: 12000 },
    )
    .then(() => true)
    .catch(() => false);
  const gpc = await page.evaluate(
    up => ({ box: Boolean(document.querySelector('.dialogue')), up }),
    lifted,
  );
  check('privacy signal: no question, barrier up', !gpc.box && gpc.up, JSON.stringify(gpc));
  await heraldSpeaks(page, 20000);
  check(
    'privacy signal: no Taelleren by the gate',
    await page.evaluate(() => !document.querySelector('.by-taeller')),
  );
  check('privacy signal: nothing sent to the statistics', page.stat.length === 0, page.stat.join());
  await done(page);
};

const startsTheWalk = async (browser, how, options, phone) => {
  const page = await open(browser, options);
  await visit(page);
  await begin(page, how, phone);
  await waitCls(page, 'velk-port', true, 8000).catch(() => {});
  check(`begin by ${how}`, await cls(page, 'velk-port'));
  await done(page);
};

const heraldAfterNo = async browser => {
  const page = await walk(browser, 'desk-nej', desk, {}, 'nej', false);
  await page.waitForTimeout(300);
  await choose(page, 'sale');
  await page
    .waitForFunction(() => document.querySelectorAll('.borg .uk.vist').length === 3, null, {
      timeout: 8000,
    })
    .catch(() => {});
  check(
    'herald: rooms lit',
    (await page.evaluate(() => document.querySelectorAll('.borg .uk.vist').length)) === 3,
  );
  check('herald: box closed', await page.evaluate(() => !document.querySelector('.dialogue')));
  await page.reload();
  await sleep(1500);
  check(
    'second visit: no welcome',
    !(await cls(page, 'velkomst')) &&
      (await page.evaluate(
        () =>
          !document.querySelector('.dialogue') &&
          getComputedStyle(document.querySelector('#velkomst') || document.body).display !== 'flex',
      )),
  );
  await sleep(1200);
  const again = await page.evaluate(() => Boolean(document.querySelector('.dialogue')));
  check('herald asks once', !again);
  await page.click('.by-herold');
  check('herald asks again on a tap', await comesTrue(page.waitForSelector('.dialogue-knap')));
  await choose(page, 'kort');
  await page
    .waitForFunction(() => document.documentElement.classList.contains('kort'), null, {
      timeout: 8000,
    })
    .catch(() => {});
  check('herald: Til kortet opens the map', await cls(page, 'kort'));
  await done(page);
};

const heraldAfterEscape = async browser => {
  const page = await walk(browser, 'desk-escape', desk, {}, 'escape', false);
  check(
    'escape: Taelleren still by the gate',
    await page.evaluate(() => Boolean(document.querySelector('.by-taeller'))),
  );
  await choose(page, 'sale');
  await sleep(3500);
  check(
    'escape: nothing asks again by itself',
    await page.evaluate(() => !document.querySelector('.dialogue')),
  );
  await page.click('.by-taeller');
  await page.waitForSelector('.dialogue-knap');
  check(
    'escape: a tap opens the question',
    /Må vi tælle med/.test(
      await page.evaluate(() => document.querySelector('.dialogue').textContent),
    ),
  );
  await sleep(2600);
  await choose(page, 'ja');
  await sleep(2500);
  check(
    'escape: answering later stores ja',
    /"valg":"ja"/.test(await stored(page, 'bmo-samtykke')),
  );
  await sleep(2000);
  check(
    'escape: Taelleren leaves',
    await page.evaluate(() => !document.querySelector('.by-taeller')),
  );
  await done(page);
};

const OTHER_FIRST_VISITS = [
  ['desk-ja', desk, {}, 'ja'],
  ['desk-1288', { viewport: { width: 1288, height: 666 } }, {}, 'nej'],
  ['desk-dark', desk, { dark: true }, 'nej'],
];

const otherFirstVisits = async browser => {
  for (const [tag, options, setup, outcome] of OTHER_FIRST_VISITS)
    await done(await walk(browser, tag, options, setup, outcome, false));
};

const skippedHalfWay = async browser => {
  const page = await open(browser, { viewport: { width: 1440, height: 900 } });
  await visit(page);
  await begin(page, 'enter', false);
  await waitCls(page, 'velk-port');
  await page.waitForSelector('.dialogue-knap');
  await sleep(2600);
  await page.click('.dialogue-knap[data-valg=nej]');
  await waitCls(page, 'velk-rejs');
  await sleep(900);
  await shoot(page, 'reveal-mid-desk');
  await page.keyboard.press('x');
  await sleep(350);
  const town = await townShown(page);
  check(
    'skip: end state at once',
    !(await cls(page, 'velkomst')) && town.visible && !town.busy && town.layers === 0,
    JSON.stringify(town),
  );
  check('skip: flag stored', (await stored(page, 'bmo-by')) === '1');
  await done(page);
};

const keyboardOnly = async browser => {
  const page = await open(browser, { viewport: { width: 1440, height: 900 } });
  await visit(page);
  await page.keyboard.press('Enter');
  await waitCls(page, 'velk-port');
  await page.waitForSelector('.dialogue-knap');
  await sleep(2600);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(
    () => document.activeElement?.dataset?.valg || document.activeElement?.className,
  );
  check('keyboard: Tab reaches the answers', /ja|nej/.test(focused), focused);
  await page.keyboard.press('Escape');
  await waitCls(page, 'velkomst', false, 25000);
  await heraldSpeaks(page, 15000);
  await sleep(2500);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page
    .waitForFunction(() => document.documentElement.classList.contains('kort'), null, {
      timeout: 8000,
    })
    .catch(() => {});
  check('keyboard: whole first visit and the map', await cls(page, 'kort'));
  await done(page);
};

const townAtOnce = async browser => {
  for (const [address, name] of [
    ['/#cookies', 'cookies'],
    ['/#privatliv', 'privatliv'],
  ]) {
    const page = await open(browser, { viewport: { width: 1440, height: 900 } });
    await page.goto(BASE + address);
    await page.waitForSelector('.gade', { state: 'attached' });
    await sleep(800);
    check(
      `${name} shows the town at once`,
      !(await cls(page, 'velkomst')) &&
        !(await page.evaluate(
          () =>
            getComputedStyle(document.querySelector('#velkomst') || document.body).display ===
            'flex',
        )),
    );
    await done(page);
  }
};

const fromASectionPage = async browser => {
  const page = await open(browser, { viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '/', { referer: BASE + '/kort/' });
  await sleep(800);
  check('from a section page: no welcome', !(await cls(page, 'velkomst')));
  await done(page);
};

const secondVisit = async browser => {
  const page = await open(browser, { viewport: { width: 1440, height: 900 } }, { entered: true });
  await visit(page);
  check(
    'second visit: town at once',
    !(await cls(page, 'velkomst')) && (await townShown(page)).visible,
  );
  await done(page);
};

const reducedMotion = async browser => {
  const page = await open(browser, { viewport: { width: 1440, height: 900 } }, { reduced: true });
  await visit(page);
  const letters = await page.evaluate(
    () => getComputedStyle(document.querySelector('.velk-b')).opacity,
  );
  check('reduced: words stand still and visible', letters === '1');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.dialogue-knap', { timeout: 4000 });
  await sleep(400);
  await page.click('.dialogue-knap[data-valg=nej]');
  await page.waitForFunction(
    () => document.querySelector('.dialogue-navn')?.textContent === 'Herolden',
    null,
    { timeout: 6000 },
  );
  const town = await townShown(page);
  check(
    'reduced: town at once, nothing animating',
    town.visible && !town.busy && town.layers === 0 && !(await cls(page, 'velkomst')),
    JSON.stringify(town),
  );
  await done(page);
};

/** The yes could not be saved: the herald waits until the visitor has closed what Tælleren says. */
const heraldWaitsForTheCounter = async browser => {
  const page = await open(browser, { viewport: { width: 390, height: 844 } }, { reduced: true });
  await visit(page);
  await page.evaluate(() => {
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (...given) {
      if (this === localStorage) throw new DOMException('no', 'QuotaExceededError');
      return setItem.apply(this, given);
    };
  });
  await page.keyboard.press('Enter');
  await page.waitForSelector('.dialogue-knap', { timeout: 4000 });
  await sleep(400);
  await choose(page, 'ja');
  await sleep(6000);
  const said = await page.locator('.dialogue').innerText();
  check(
    'lost yes: Tælleren is not cut off',
    /^Tælleren\s+Jeg tæller dig ikke med/.test(said),
    said,
  );
  await shoot(page, 'lost-yes');
  await choose(page, 'luk').catch(() => {});
  const isHeard = await comesTrue(heraldSpeaks(page, 6000));
  check('lost yes: and then the herald speaks', isHeard);
  await done(page);
};

const PHONE_SIZES = [
  ['iphone-390', 390, 664],
  ['iphone-375', 375, 667],
  ['iphone-375-kort', 375, 553],
  ['iphone-320', 320, 568],
];

const sized = (width, height) => ({
  ...phoneOptions,
  viewport: { width, height },
  screen: { width, height },
});

const firstVisitOnAPhone = async safari => {
  for (const [tag, setup] of [
    ['iphone', {}],
    ['iphone-dark', { dark: true }],
  ]) {
    const page = await walk(safari, tag, phoneOptions, setup, 'nej', true);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`${tag} no sideways overflow`, over <= 0, String(over));
    await choose(page, 'sale', true);
    await done(page);
  }
  for (const [tag, width, height] of PHONE_SIZES)
    await done(await walk(safari, tag, sized(width, height), {}, 'nej', true));
};

const smallestPhone = async safari => {
  const page = await open(safari, sized(320, 568));
  await visit(page);
  await sleep(3200);
  const fit = await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    const strong = box('.velkomst-hej strong');
    const knap = box('.velkomst-vink');
    const logo = box('main > .logo');
    return {
      strong: strong.width,
      strongH: strong.height,
      knapTop: knap.top,
      knapBottom: knap.bottom,
      knapH: knap.height,
      w: innerWidth,
      h: innerHeight,
      logoBottom: logo.bottom,
      hejTop: box('.velkomst-hej').top,
      over: document.documentElement.scrollWidth - innerWidth,
    };
  });
  check(
    '320: fits, hint tall enough, no overflow',
    fit.strong <= fit.w - 20 &&
      fit.knapH >= 48 &&
      fit.knapBottom <= fit.h - 50 &&
      fit.over <= 0 &&
      fit.logoBottom <= fit.hejTop + 4 &&
      fit.strongH < 100,
    JSON.stringify(fit),
  );
  await shoot(page, 'welcome-320');
  await gateAt320(page);
  await done(page);
};

const gateAt320 = async page => {
  await page.tap('.velkomst-vink');
  await page.waitForSelector('.dialogue-knap');
  await sleep(2800);
  const gate = await page.evaluate(() => {
    const box = document.querySelector('.dialogue').getBoundingClientRect();
    const taeller = document.querySelector('.vp-taeller').getBoundingClientRect();
    return {
      boxTop: box.top,
      boxBottom: box.bottom,
      top: taeller.top,
      feet: taeller.bottom,
      buttons: [...document.querySelectorAll('.dialogue-knap')].map(
        k => k.getBoundingClientRect().height,
      ),
    };
  });
  check(
    '320: gate scene clear of the box',
    gate.feet <= gate.boxTop + 6 || gate.top >= gate.boxBottom - 6,
    JSON.stringify(gate),
  );
  await shoot(page, 'gate-320');
};

const SCREENS = [
  ['1440x900', 'chromium', { viewport: { width: 1440, height: 900 } }, false],
  ['1280x720', 'chromium', { viewport: { width: 1280, height: 720 } }, false],
  ['iphone13', 'webkit', phoneOptions, true],
  [
    'iphone-se',
    'webkit',
    {
      ...devices['iPhone SE'],
      viewport: { width: 375, height: 667 },
      screen: { width: 375, height: 667 },
    },
    true,
  ],
  ['pixel7', 'chromium', { ...devices['Pixel 7'] }, true],
];

const walksToHisSpot = async engines => {
  for (const [name, engine, options, phone] of SCREENS)
    await entrance(engines[engine], `entrance ${name}`, options, {}, phone);
  for (const [name, engine, options, phone] of [SCREENS[0], SCREENS[2]]) {
    const browser = engines[engine];
    const tag = `entrance ${name}`;
    await entrance(browser, `${tag} known answer`, options, { consent: true }, phone);
    await entrance(browser, `${tag} reduced`, options, { reduced: true }, phone);
    for (const when of ['walk', 'mid']) {
      const byKey = await entrance(
        browser,
        `${tag} skip ${when} key`,
        options,
        {},
        phone,
        `${when}-key`,
      );
      const byTap = await entrance(
        browser,
        `${tag} skip ${when} tap`,
        options,
        {},
        phone,
        `${when}-tap`,
      );
      check(
        `${tag} skip ${when}: key and tap end the same`,
        Math.abs(byKey.c - byTap.c) <= 2 && Math.abs(byKey.b - byTap.b) <= 2,
        JSON.stringify([byKey, byTap]),
      );
    }
  }
};

const policyFromTheGate = async engines => {
  for (const how of ['esc', 'back', 'outside', 'answer-ja', 'answer-nej'])
    await policyAtGate(engines.chromium, 'policy desk', desk, false, how);
  for (const how of ['esc', 'back', 'answer-ja', 'answer-nej'])
    await policyAtGate(engines.webkit, 'policy iphone', phoneOptions, true, how);
};

const desktop = await chromium.launch();

const safariFirst = await webkit.launch();
await firstPaint(desktop, 'desk', desk);
await firstPaint(safariFirst, 'iphone', phoneOptions);
await safariFirst.close();

await privacySignal(desktop);
for (const how of ['wheel', 'enter', 'space', 'button'])
  await startsTheWalk(desktop, how, desk, false);
await startsTheWalk(
  desktop,
  'swipe',
  { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  true,
);
await heraldAfterNo(desktop);
await heraldAfterEscape(desktop);
await otherFirstVisits(desktop);
await skippedHalfWay(desktop);
await keyboardOnly(desktop);
await townAtOnce(desktop);
await fromASectionPage(desktop);
await secondVisit(desktop);
await reducedMotion(desktop);
await heraldWaitsForTheCounter(desktop);
await desktop.close();

const safari = await webkit.launch();
await firstVisitOnAPhone(safari);
await smallestPhone(safari);
await safari.close();

const engines = { chromium: await chromium.launch(), webkit: await webkit.launch() };
await walksToHisSpot(engines);
await policyFromTheGate(engines);
await engines.chromium.close();
await engines.webkit.close();
finish();
