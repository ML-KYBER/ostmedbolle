import { poll } from '../../support/studio/suite.mjs';
import {
  HOME,
  ME,
  check,
  current,
  finish,
  open,
  screenIs,
  shared,
  step,
  stubbing,
} from './common.mjs';

export async function phoneEdges() {
  await step(`${shared.label}: tab bar, fade and safe areas`, async () => {
    if (shared.wideView) return;
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    const bar = await page.evaluate(() => {
      const box = node => {
        const rect = node.getBoundingClientRect();
        return { x: rect.x, w: rect.width, right: rect.right, top: rect.top, bottom: rect.bottom };
      };
      const faner = document.querySelector('.faner');
      const fade = getComputedStyle(document.body, '::after');
      return {
        faner: box(faner),
        plus: box(faner.querySelector('.plus')),
        hjem: box(faner.querySelector('[data-til="hjem"]')),
        steder: box(faner.querySelector('[data-til="steder"]')),
        statistik: box(faner.querySelector('[data-til="statistik"]')),
        mere: box(faner.querySelector('[data-til="mere"]')),
        fadeContent: fade.content,
        fadeHeight: parseFloat(fade.height),
        fadeImage: fade.backgroundImage,
        rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
      };
    });
    const centre = bar.faner.x + bar.faner.w / 2;
    check(
      `${shared.label}: the plus sits dead centre of the bar`,
      Math.abs(bar.plus.x + bar.plus.w / 2 - centre) < 1.5,
      `${bar.plus.x + bar.plus.w / 2} vs ${centre}`,
    );
    const plusEdge = centre + 2.25 * bar.rem;
    const innerRight = bar.faner.right - 2 - 0.3 * bar.rem;
    const right = (bar.statistik.x + bar.statistik.w / 2 + bar.mere.x + bar.mere.w / 2) / 2;
    check(
      `${shared.label}: Statistik and Mere fill the right half`,
      Math.abs(right - (plusEdge + innerRight) / 2) < 2 && bar.statistik.right <= bar.mere.x + 0.5,
      `${right} vs ${(plusEdge + innerRight) / 2}`,
    );
    const left = (bar.hjem.x + bar.hjem.w / 2 + bar.steder.x + bar.steder.w / 2) / 2;
    check(
      `${shared.label}: Hjem and Steder fill the left half`,
      Math.abs(centre - left - (right - centre)) < 3,
      `${left} ${right}`,
    );
    check(
      `${shared.label}: a fade sits above the bar`,
      bar.fadeContent !== 'none' &&
        bar.fadeHeight >= 6.5 * bar.rem &&
        bar.fadeImage.includes('linear-gradient'),
      JSON.stringify([bar.fadeContent, bar.fadeHeight]),
    );
    const insets = await page.evaluate(() => {
      document.documentElement.style.setProperty('--sab', '34px');
      const faner = document.querySelector('.faner').getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(document.getElementById('indhold')).paddingBottom);
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      return { gap: innerHeight - faner.bottom, pad, rem };
    });
    check(
      `${shared.label}: the bar clears the home indicator`,
      insets.gap >= 34 + 0.75 * insets.rem - 1,
      JSON.stringify(insets),
    );
    check(
      `${shared.label}: the content padding counts the home indicator`,
      insets.pad >= 34 + 6.8 * insets.rem - 1,
      JSON.stringify(insets),
    );
    await finish(`${shared.label} tab bar`, handle);
  });

  await step(`${shared.label}: top padding counts the status bar`, async () => {
    if (shared.wideView) return;
    const notch = 47;
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
      allowHttp: true,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.evaluate(
      value => document.documentElement.style.setProperty('--sat', `${value}px`),
      notch,
    );
    const top = () =>
      page.evaluate(() => {
        const section = document.querySelector('#indhold > section');
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const tops = [...section.querySelectorAll('*')]
          .filter(
            node => node.getClientRects().length && getComputedStyle(node).position !== 'fixed',
          )
          .map(node => node.getBoundingClientRect().top);
        return {
          screen: section.dataset.skaerm,
          pad: parseFloat(getComputedStyle(document.getElementById('indhold')).paddingTop),
          rem,
          first: Math.min(...tops),
        };
      });
    for (const hash of [
      '#hjem',
      '#steder',
      '#papirkurv',
      '#sikkerhed',
      '#eksport',
      '#mere',
      '#ny',
    ]) {
      await page.evaluate(next => {
        location.hash = next;
      }, hash);
      await page.waitForFunction(
        name => document.querySelector('#indhold > section')?.dataset.skaerm.startsWith(name),
        hash.slice(1),
      );
      await page.waitForTimeout(150);
      const found = await top();
      check(
        `${shared.label}: ${hash} starts below the status bar`,
        found.pad >= notch + 1.1 * found.rem - 1 && found.first >= notch - 1,
        JSON.stringify(found),
      );
    }
    await page.evaluate(async () => {
      location.hash = '#hjem';
      (await import('/assets/js/core/shell.js')).notify('Prøvebesked');
    });
    await page.waitForSelector('.toast');
    await page.waitForTimeout(500);
    const toast = await page.evaluate(
      () => document.querySelector('.toast').getBoundingClientRect().top,
    );
    check(
      `${shared.label}: the toast sits below the status bar`,
      toast >= notch - 1,
      String(toast),
    );
    await finish(`${shared.label} top inset`, handle);
    const out = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: { mig: { ok: true, inde: false } },
    });
    await out.page.waitForSelector('body[data-klar] #login');
    await out.page.evaluate(
      value => document.documentElement.style.setProperty('--sat', `${value}px`),
      notch,
    );
    const login = await out.page.evaluate(() => {
      const root = document.querySelector('#login');
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const tops = [...root.querySelectorAll('*')]
        .filter(node => node.getClientRects().length)
        .map(node => node.getBoundingClientRect().top);
      return {
        pad: parseFloat(getComputedStyle(root).paddingTop),
        rem,
        first: Math.min(...tops),
      };
    });
    check(
      `${shared.label}: login starts below the status bar`,
      login.pad >= notch + 1.1 * login.rem - 1 && login.first >= notch - 1,
      JSON.stringify(login),
    );
    await finish(`${shared.label} login top inset`, out);
  });
}

export async function ringsAndResizing() {
  await step(`${shared.label}: no focus ring at load or after a pointer route change`, async () => {
    const out = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: { mig: { ok: true, inde: false } },
    });
    await out.page.waitForSelector('body[data-klar]');
    const ringOut = await out.page.evaluate(() => {
      const el = document.querySelector(':focus-visible');
      return el && getComputedStyle(el).outlineStyle !== 'none' ? el.className : null;
    });
    check(`${shared.label}: login has no ring at load`, ringOut === null, String(ringOut));
    await finish(`${shared.label} login ring`, out);
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.waitForFunction(() => document.activeElement?.tagName === 'H1');
    const ring = () =>
      page.evaluate(() => {
        const el = document.querySelector(':focus-visible');
        return el && getComputedStyle(el).outlineStyle !== 'none' ? el.className : null;
      });
    check(`${shared.label}: Hjem has no ring at load`, (await ring()) === null);
    const link = shared.wideView ? '.side-nav a[data-til="steder"]' : '.faner a[data-til="steder"]';
    await page.click(link);
    await screenIs(page, 'steder');
    await page.waitForTimeout(900);
    check(`${shared.label}: no ring after a pointer route change`, (await ring()) === null);
    await page.click(
      shared.wideView ? '.side-nav a[data-til="hjem"]' : '.faner a[data-til="hjem"]',
    );
    await screenIs(page, 'hjem');
    await page.waitForTimeout(100);
    check(`${shared.label}: no ring after going back to Hjem by pointer`, (await ring()) === null);
    if (shared.wideView) {
      const radius = await page.evaluate(
        () => getComputedStyle(document.querySelector('.side-logo')).borderRadius,
      );
      check(`${shared.label}: the logo link has a rounded shape`, parseFloat(radius) >= 16, radius);
    }
    await finish(`${shared.label} ring`, handle);
  });

  await step(
    `${shared.label}: crossing 1200 px keeps the action bar and the kept screens`,
    async () => {
      const stub = `
import { setActionBar } from '../core/shell.js';
import { h } from '../core/dom.js';
export function mount(root) {
  window.clicks = 0;
  root.append(h('h1', 'Prøve'), h('div', { style: { height: '3000px' } }));
  setActionBar(h('button#videre.btn.fuld.ost', { type: 'button', onclick: () => { window.clicks += 1; } }, 'Videre'));
}
`;
      const across =
        shared.viewport.width >= 1200
          ? { width: 1100, height: shared.viewport.height }
          : { width: 1300, height: shared.viewport.height };
      const handle = await open(shared.browser, shared.server, {
        viewport: shared.viewport,
        table: shared.table,
        setup: stubbing({ '**/assets/js/review/review-flow.js': stub }),
        hash: '#ny/abcdef0123456789abcdef0123456789/2',
      });
      const { page } = handle;
      await page.waitForSelector('#handling #videre');
      await page.evaluate(() => {
        document.querySelector('#indhold > section').dataset.mark = 'kept';
        window.scrollTo(0, 400);
      });
      const bar = () =>
        page.evaluate(() => {
          const box = document.getElementById('handling');
          const button = box.querySelector('#videre');
          return {
            there: button !== null && !box.hidden && getComputedStyle(box).display !== 'none',
            flag: document.body.hasAttribute('data-handling'),
            kept: document.querySelector('#indhold > section')?.dataset.mark === 'kept',
            sections: document.querySelectorAll('#indhold > section').length,
            scroll: Math.round(scrollY),
            hash: location.hash,
          };
        });
      const clicks = () => page.evaluate(() => window.clicks);
      await page.click('#videre');
      check(`${shared.label}: the step button works before resizing`, (await clicks()) === 1);
      let expected = 1;
      for (const [name, size] of [
        ['across 1200 px', across],
        ['back again', { width: shared.viewport.width, height: shared.viewport.height }],
      ]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(350);
        const now = await bar();
        check(
          `${shared.label}: ${name}: the action bar is still there`,
          now.there && now.flag,
          JSON.stringify(now),
        );
        check(
          `${shared.label}: ${name}: the step stays mounted, scroll and hash kept`,
          now.kept &&
            now.sections === 1 &&
            now.scroll >= 300 &&
            now.hash === '#ny/abcdef0123456789abcdef0123456789/2',
          JSON.stringify(now),
        );
        await page.click('#videre');
        expected += 1;
        check(
          `${shared.label}: ${name}: the step button still works`,
          (await clicks()) === expected,
        );
      }
      await finish(`${shared.label} crossing`, handle);

      const place = await open(shared.browser, shared.server, {
        viewport: shared.viewport,
        table: shared.table,
        hash: '#sted/abc123',
        allowHttp: true,
      });
      await screenIs(place.page, 'sted');
      await place.page.evaluate(() => {
        document.querySelector('[data-skaerm="sted"]').dataset.mark = 'kept';
      });
      const panes = () =>
        place.page.evaluate(() => ({
          screens: [...document.querySelectorAll('#indhold > [data-skaerm]')].map(
            node => node.dataset.skaerm,
          ),
          kept: document.querySelector('#indhold > [data-skaerm="sted"]')?.dataset.mark === 'kept',
          hash: location.hash,
        }));
      let both;
      for (const [name, size] of [
        ['across 1200 px', across],
        ['back again', { width: shared.viewport.width, height: shared.viewport.height }],
      ]) {
        await place.page.setViewportSize(size);
        both = size.width >= 1200;
        await place.page
          .waitForFunction(
            count => document.querySelectorAll('#indhold > [data-skaerm]').length === count,
            both ? 2 : 1,
            { timeout: 3000 },
          )
          .catch(() => null);
        const now = await panes();
        check(
          `${shared.label}: #sted/<id> ${name}: ${both ? 'the list pane comes' : 'the list pane goes'}`,
          JSON.stringify(now.screens) === JSON.stringify(both ? ['steder', 'sted'] : ['sted']) &&
            now.kept &&
            now.hash === '#sted/abc123',
          JSON.stringify(now),
        );
      }
      await finish(`${shared.label} panes`, place);
    },
  );
}

export async function screensThatFail() {
  await step(`${shared.label}: a screen that throws`, async () => {
    const throwing = {
      '**/assets/js/places/trash.js':
        "export function mount() { throw new Error('the bin is broken'); }",
      '**/assets/js/pages/more.js': "export async function mount() { throw new Error('no more'); }",
    };
    const setup = stubbing(throwing, ['**/assets/js/pages/export.js']);
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      table: shared.table,
      setup,
      allowFailed: true,
    });
    const { page, issues } = handle;
    await screenIs(page, 'hjem');
    for (const [hash, reason] of [
      ['papirkurv', /the bin is broken/],
      ['mere', /no more/],
      ['eksport', /import|export\.js/i],
    ]) {
      await page.evaluate(next => {
        location.hash = `#${next}`;
      }, hash);
      await page.waitForSelector(`#indhold > [data-skaerm="${hash}"] .kort h2`);
      const text = await page.locator(`#indhold > [data-skaerm="${hash}"]`).innerText();
      check(
        `${shared.label}: #${hash} shows an error card`,
        text.includes('Her gik noget galt'),
        text,
      );
      check(
        `${shared.label}: the shell survives #${hash}`,
        (await page.locator('#app').isVisible()) &&
          (await page.locator('#medlem-chip').count()) === 1,
      );
      check(
        `${shared.label}: the console says why #${hash} does not open`,
        await poll(() => issues.some(issue => issue.startsWith('console ') && reason.test(issue))),
        issues,
      );
    }
    await page.evaluate(() => {
      location.hash = '#hjem';
    });
    await page.waitForSelector('#indhold > [data-skaerm="hjem"] h1');
    check(
      `${shared.label}: Hjem works after the errors`,
      (await current(page)).screens.length === 1,
    );
    await handle.context.close();
  });
}

export async function theServersOwnAnswers() {
  await step(`${shared.label}: the server's own answers`, async () => {
    const handle = await open(shared.browser, shared.server, {
      viewport: shared.viewport,
      signedIn: true,
    });
    const { page } = handle;
    await screenIs(page, 'hjem');
    await page.waitForSelector('[data-skaerm="hjem"] h1');
    check(
      `${shared.label}: the server's own session opens the app`,
      (await page.evaluate(() => document.body.dataset.vis)) === 'app',
    );
    check(
      `${shared.label}: the server's own name is in the greeting`,
      (await page.locator('[data-skaerm="hjem"] h1').innerText()) === 'Hej Test A',
    );
    await page
      .waitForSelector('[data-skaerm="hjem"] .tal, [data-skaerm="hjem"] .kort', { timeout: 5000 })
      .catch(() => null);
    await handle.idle();
    await page.reload();
    await screenIs(page, 'hjem');
    check(
      `${shared.label}: the server's own session survives a reload`,
      (await page.evaluate(() => document.body.dataset.vis)) === 'app',
    );
    await finish(`${shared.label} the server's own answers`, handle);
    const out = await open(shared.browser, shared.server, { viewport: shared.viewport });
    await out.page.waitForSelector('body[data-klar]');
    check(
      `${shared.label}: without a cookie the server's answer shows login`,
      (await out.page.evaluate(() => document.body.dataset.vis)) === 'login',
    );
    await finish(`${shared.label} logged out on the server`, out);
  });
}

export async function besideTheNotch(browser, server) {
  for (const [width, height, part] of [
    [852, 393, '.faner'],
    [932, 430, '.side-nav .ik'],
  ]) {
    const handle = await open(browser, server, {
      viewport: { width, height },
      hash: '#hjem',
      table: { mig: ME, hjem: HOME },
    });
    const { context, page } = handle;
    const devtools = await context.newCDPSession(page);
    await devtools.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 59, right: 59 } });
    await screenIs(page, 'hjem');
    await page.waitForSelector('[data-skaerm="hjem"] .tal');
    const { left, right, cut } = await page.evaluate(selector => {
      const box = document.querySelector(selector).getBoundingClientRect();
      const tiles = [...document.querySelectorAll('.tal .m')];
      return {
        left: box.left,
        right: Math.max(box.right, ...tiles.map(tile => tile.getBoundingClientRect().right)),
        cut: tiles.filter(tile => tile.scrollWidth > tile.clientWidth).length,
      };
    }, part);
    check(`phone ${width} sideways: clear of the notch on the left`, left >= 59, left);
    check(`phone ${width} sideways: clear of the right edge`, right <= width - 56, right);
    check(`phone ${width} sideways: no tile cuts its text`, cut === 0, cut);
    await handle.context.close();
  }
}
