import { comesTrue } from '../../support/comes-true.mjs';
import { webkit } from '../../support/browsers.mjs';
import { check, forward, newPage, open, shared, skaerm, step, walkSteps } from './common.mjs';

export async function previewStaysPut() {
  await step('computer: the preview card keeps its place on all four steps', async () => {
    const wide = await newPage(shared.chromiumBrowser, shared.server, {
      viewport: { width: 1440, height: 900 },
    });
    const view = wide.page;
    try {
      const where = () =>
        view.evaluate(() => {
          const left = selector => {
            const box = document.querySelector(selector)?.getBoundingClientRect();
            return box ? Math.round(box.left) : null;
          };
          return {
            card: left('aside.live .offentlig'),
            column: left('.ny-to > div'),
            button: left('#handling .btn'),
            width: Math.round(
              document.querySelector('#handling .btn').getBoundingClientRect().width,
            ),
            bottom: Math.round(
              document.querySelector('#handling .btn').getBoundingClientRect().bottom,
            ),
          };
        });
      const seen = await walkSteps(view, shared.server, shared.rondo.id, where);
      const cards = seen.map(item => item.card);
      check(
        'grid: the preview card has the same left edge on steps 1 to 4',
        cards.every(x => x !== null && Math.abs(x - cards[0]) <= 1),
        cards.join(','),
      );
      check(
        'grid: the card sits in the right column, clear of the form',
        seen.every(item => item.card - item.column > 500),
        JSON.stringify(seen),
      );
      check(
        'grid: the main button lines up with the form column on every step',
        seen.every(item => Math.abs(item.button - item.column) <= 1),
        JSON.stringify(seen),
      );
      const reach = await view.evaluate(() => {
        const box = document.querySelector('aside.live .offentlig').getBoundingClientRect();
        return document.documentElement.scrollHeight - (box.bottom + scrollY);
      });
      check('grid: the page scrolls far enough to show the whole card', reach >= -1, String(reach));
      check(
        'grid: the publish button is in view on step 4 without scrolling',
        seen[3].bottom <= 900,
        String(seen[3].bottom),
      );
      check(
        'grid: the publish button is 260 px wide, like Videre',
        seen.every(item => item.width >= 259),
        seen.map(item => item.width).join(','),
      );
    } finally {
      await wide.context.close();
    }
  });
}

export async function sameHeight() {
  await step('every step starts at the same height at 1440 and 390 px', async () => {
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ]) {
      const tall = await newPage(shared.chromiumBrowser, shared.server, {
        viewport: { width, height },
      });
      try {
        const seen = await walkSteps(tall.page, shared.server, shared.rondo.id, () =>
          tall.page.evaluate(() => {
            const top = (selector, fixed) => {
              const box = document.querySelector(selector)?.getBoundingClientRect();
              return box && box.width > 0 ? box.top + (fixed ? 0 : scrollY) : null;
            };
            return {
              heading: top('.ny-to > div > :first-child'),
              card: top('aside.live .offentlig'),
              button: top('#handling .btn', true),
            };
          }),
        );
        const level = key =>
          seen.every(item => item[key] !== null && Math.abs(item[key] - seen[0][key]) <= 1);
        check(
          `height ${width}: the step heading starts at the same y on steps 1 to 4`,
          level('heading'),
          JSON.stringify(seen),
        );
        if (width >= 900) {
          check(
            `height ${width}: the preview card starts at the same y on steps 1 to 4`,
            level('card'),
            JSON.stringify(seen),
          );
        } else {
          check(
            `height ${width}: the main button sits at the same y on steps 1 to 4`,
            level('button'),
            JSON.stringify(seen),
          );
        }
      } finally {
        await tall.context.close();
      }
    }
  });
}

export async function auditAddresses() {
  await step('the screens in the audit', async () => {
    for (const [hash, name] of [
      [`#ny/abcdef0123456789abcdef0123456789/2?sted=${shared.rondo.id}`, 'ny-karakterer'],
      [`#ny/abcdef0123456789abcdef0123456789/3`, 'ny-detaljer'],
      [`#ny/abcdef0123456789abcdef0123456789/4`, 'ny-udgiv'],
    ]) {
      await open(shared.page, shared.server, hash);
      check(`audit route ${name} shows`, await comesTrue(skaerm(shared.page, name)));
    }
    await open(shared.page, shared.server, '#ny/abcdef0123456789abcdef0123456789/4');
    await skaerm(shared.page, 'ny-udgiv');
    await forward(shared.page).click({ force: true });
    await skaerm(shared.page, 'ny-sted');
    check(
      'publish: an empty draft goes back to step 1 with its message',
      await shared.page.locator('#sted-fejl').isVisible(),
    );
  });

  shared.violations = await shared.page.evaluate(() => window.violations);
}

export async function computerStayedClean() {
  check(
    'desktop: no policy violations',
    shared.violations.length === 0,
    shared.violations.join(' | '),
  );
  // Asked for on purpose: a place that is not there, and a draft without having the team key.
  const known = [/id=0123456789abcdef/, /h=kladder$/, /responded with a status of 40[34] /];
  const unexpected = shared.desktop.problems.filter(
    problem => !known.some(pattern => pattern.test(problem)),
  );
  check('desktop: no console or network errors', unexpected.length === 0, unexpected.join(' | '));
  await shared.desktop.context.close();

  shared.webkitBrowser = await webkit.launch();
}
