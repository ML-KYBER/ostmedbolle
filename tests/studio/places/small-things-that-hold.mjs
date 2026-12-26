import { callAsMember } from '../../support/studio-client.mjs';
import { poll } from '../../support/studio-suite.mjs';
import { check, editor, list, newPage, open, place, ready, step, toast, undo } from './common.mjs';

export const uncovered = (view, selector) =>
  view.evaluate(query => {
    const node = document.querySelector(query);
    const box = node.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const toast = document.getElementById('toast').getBoundingClientRect();
    const apart =
      box.right <= toast.left ||
      box.left >= toast.right ||
      box.bottom <= toast.top ||
      box.top >= toast.bottom;
    return (hit === node || node.contains(hit)) && apart;
  }, selector);

export async function polishSuite(engine, server, browser, counters, page, id) {
  await step(`${engine}: list at two-pane width`, async () => {
    const wide = await newPage(browser, server, counters, { width: 1280, height: 520 });
    const view = wide.page;
    await open(view, server, '#steder');
    await list(view).locator('ul.raekker a.rad').first().waitFor({ timeout: 8000 });
    const card = list(view).locator('.vaelg-sted');
    check('polish: an empty card asks for a place', await poll(() => card.isVisible()));
    check(
      'polish: the empty card says Vælg et sted',
      (await card.locator('h2').innerText()) === 'Vælg et sted',
    );
    const pills = await list(view)
      .locator('.pille')
      .evaluateAll(nodes =>
        nodes.map(node => [node.getBoundingClientRect().width, getComputedStyle(node).textAlign]),
      );
    check(
      'polish: score pills are 44px wide with centred digits',
      pills.length > 0 && pills.every(([width, align]) => width >= 43.5 && align === 'center'),
    );
    const all = list(view).locator('ul.raekker a.rad');
    const last = await all.nth(Math.floor((await all.count()) * 0.6)).getAttribute('data-id');
    await open(view, server, `#sted/${last}`);
    await ready(view, last);
    check('polish: the empty card goes when a place opens', !(await card.isVisible()));
    const seen = () =>
      view.evaluate(() => {
        const pane = document.querySelector('[data-skaerm="steder"]');
        const row = pane.querySelector('a.rad.aaben');
        if (!row) return false;
        const scroller = pane.querySelector('.liste-rul');
        const box = scroller.getBoundingClientRect();
        const top = pane.querySelector('.liste-top').getBoundingClientRect();
        const spot = row.getBoundingClientRect();
        const middle = box.top + box.height / 2;
        return (
          scroller.scrollTop > 0 &&
          spot.top >= box.top - 1 &&
          spot.bottom <= box.bottom + 1 &&
          Math.abs(spot.top + spot.height / 2 - middle) <= 3 &&
          top.bottom <= box.top + 1 &&
          pane.getBoundingClientRect().top <= top.top + 1
        );
      });
    check('polish: the open row is centred in the list, below the heading', await poll(seen));
    check(
      'polish: the open row is marked',
      await view.evaluate(() => {
        const row = document.querySelector('[data-skaerm="steder"] a.rad.aaben');
        return (
          row.getAttribute('aria-current') === 'true' &&
          getComputedStyle(row).backgroundColor !== 'rgba(0, 0, 0, 0)'
        );
      }),
    );
    check(
      'polish: no page errors at two-pane width',
      wide.problems.length === 0,
      wide.problems.join(' | '),
    );
    await wide.context.close();
  });
  await step(`${engine}: list on a phone`, async () => {
    const small = await newPage(browser, server, counters, { width: 390, height: 844 });
    const view = small.page;
    await open(view, server, '#steder');
    await list(view).locator('ul.raekker a.rad').first().waitFor({ timeout: 8000 });
    const rows = list(view).locator('.liste-rul > .chips');
    check(
      'polish: a Bydel label leads the district row',
      (await rows.nth(1).locator('.chips-etiket').innerText()) === 'Bydel',
    );
    const gaps = await view.evaluate(() => {
      const pane = document.querySelector('[data-skaerm="steder"]');
      const box = selector => pane.querySelector(selector).getBoundingClientRect();
      const search = box('.soeg');
      const first = box('.chips[aria-label="Filtre"] .chip');
      const second = box('.chips[aria-label="Bydele"] .chip');
      return [first.top - search.bottom, second.top - first.bottom];
    });
    check(
      'polish: equal gaps between search and the chip rows',
      Math.abs(gaps[0] - gaps[1]) < 1.5 && gaps[1] >= 8,
      gaps.join(' vs '),
    );
    const district = rows.nth(1);
    check(
      'polish: a scrolling row fades at the right edge',
      await poll(() => district.evaluate(node => node.hasAttribute('data-mer'))),
    );
    await district.evaluate(node => {
      node.scrollLeft = node.scrollWidth;
    });
    check(
      'polish: the fade goes at the end of the row',
      await poll(() => district.evaluate(node => !node.hasAttribute('data-mer'))),
    );
    const lines = await list(view)
      .locator('.tekst .sub')
      .evaluateAll(nodes =>
        nodes.every(
          node =>
            node.getBoundingClientRect().height <=
            2 * parseFloat(getComputedStyle(node).lineHeight) + 1,
        ),
      );
    check('polish: list detail lines stay within two lines', lines);
    check(
      'polish: no page errors on a phone',
      small.problems.length === 0,
      small.problems.join(' | '),
    );
    await small.context.close();
  });
  await step(`${engine}: a direct load at 1440`, async () => {
    const wide = await newPage(browser, server, counters, { width: 1440, height: 900 });
    const view = wide.page;
    await open(view, server, '#steder');
    await list(view).locator('ul.raekker a.rad').first().waitFor({ timeout: 8000 });
    const district = await list(view)
      .locator('.chips[aria-label="Bydele"] .chip')
      .evaluateAll(nodes => nodes.map(node => Math.round(node.getBoundingClientRect().top)));
    check(
      'direct: the district chips share one row',
      district.length > 1 && district.every(top => top === district[0]),
      district.join(','),
    );
    check(
      'direct: the district row fades while it scrolls',
      await list(view)
        .locator('.chips[aria-label="Bydele"]')
        .evaluate(node => node.scrollWidth <= node.clientWidth || node.hasAttribute('data-mer')),
    );
    const all = list(view).locator('ul.raekker a.rad');
    const target = await all.nth(Math.floor((await all.count()) * 0.8)).getAttribute('data-id');
    await open(view, server, `#sted/${target}`);
    await ready(view, target);
    const shown = () =>
      view.evaluate(() => {
        const scroller = document.querySelector('[data-skaerm="steder"] .liste-rul');
        const row = scroller.querySelector('a.rad.aaben');
        if (!row) return 'no open row';
        const box = scroller.getBoundingClientRect();
        const spot = row.getBoundingClientRect();
        const tint = getComputedStyle(row).backgroundColor;
        if (scroller.scrollTop === 0) return 'not scrolled';
        if (spot.top < box.top || spot.bottom > box.bottom) return 'outside the list box';
        if (tint === 'rgba(0, 0, 0, 0)') return 'no tint';
        return 'ok';
      });
    check(
      'direct: the open row is visible and tinted',
      await poll(async () => (await shown()) === 'ok'),
      await shown(),
    );
    await view.evaluate(() => {
      const scroller = document.querySelector('[data-skaerm="steder"] .liste-rul');
      const links = scroller.querySelectorAll('a.rad');
      links[links.length - 1].focus();
    });
    check(
      'direct: focus at the end of the list scrolls it away',
      await view.evaluate(() => {
        const scroller = document.querySelector('[data-skaerm="steder"] .liste-rul');
        const row = scroller.querySelector('a.rad.aaben').getBoundingClientRect();
        return row.bottom < scroller.getBoundingClientRect().top;
      }),
    );
    await view.keyboard.press('Tab');
    check(
      'direct: tabbing out brings the open row back',
      await poll(async () => (await shown()) === 'ok'),
      await shown(),
    );
    await view.evaluate(() => {
      document.querySelector('[data-skaerm="steder"] .liste-rul').scrollTop = 0;
    });
    const lastChip = list(view).locator('.chips[aria-label="Filtre"] .chip').last();
    await lastChip.focus();
    check(
      'direct: focus on the last status chip scrolls its row',
      await view.evaluate(
        () => document.querySelector('.chips[aria-label="Filtre"]').scrollLeft > 0,
      ),
    );
    await view.keyboard.press('Tab');
    check(
      'direct: tabbing out of the row brings it back to the start',
      await poll(() =>
        view.evaluate(() => document.querySelector('.chips[aria-label="Filtre"]').scrollLeft === 0),
      ),
    );
    const first = await view.evaluate(() => {
      const scroller = document.querySelector('[data-skaerm="steder"] .liste-rul');
      scroller.scrollTop = 0;
      const chip = scroller.querySelector('.chip').getBoundingClientRect();
      return chip.top - scroller.getBoundingClientRect().top;
    });
    check('direct: the first line sits clear of the top fade', first >= 7, String(first));
    const parts = await view.evaluate(() => {
      const box = node => node.getBoundingClientRect();
      const chips = [...document.querySelectorAll('[data-skaerm="sted"] .tider-valg .chip')];
      return {
        tops: chips.map(chip => Math.round(box(chip).top)),
        caption: box(document.querySelector('.sted-c > .sub')).left,
        card: box(document.querySelector('.sted-c .offentlig')).left,
      };
    });
    check(
      'direct: the three hours chips share one row',
      parts.tops.length === 3 && parts.tops.every(top => top === parts.tops[0]),
      parts.tops.join(','),
    );
    check(
      'direct: the caption starts at the card edge',
      Math.abs(parts.caption - parts.card) <= 1,
      `${parts.caption} ${parts.card}`,
    );
    check('direct: no page errors', wide.problems.length === 0, wide.problems.join(' | '));
    await wide.context.close();
  });
  await step(`${engine}: Udgiv clear of the save toast at 1440`, async () => {
    const wide = await newPage(browser, server, counters, { width: 1440, height: 900 });
    const view = wide.page;
    await open(view, server, `#sted/${id}`);
    await ready(view, id);
    const bun = (await place(server, id)).bun;
    await editor(view).locator('.bollevalg button[aria-pressed="false"]').first().click();
    check('polish: the save toast shows', await poll(() => toast(view).isVisible()));
    const udgiv = editor(view).locator('.top .udgiv-knap');
    check('polish: Udgiv shows beside the tag', await poll(() => udgiv.isVisible()));
    check(
      'polish: Udgiv is not under the toast',
      await uncovered(view, '[data-skaerm="sted"] .top .udgiv-knap'),
    );
    check(
      'polish: Udgiv sits left of Gemt',
      await view.evaluate(() => {
        const head = document.querySelector('[data-skaerm="sted"] .top');
        const left = head.querySelector('.udgiv-knap').getBoundingClientRect();
        const stamp = head.querySelector('.gemt').getBoundingClientRect();
        return left.right <= stamp.left;
      }),
    );
    await undo(view);
    check(
      'polish: the clear check leaves the data as it was',
      await poll(async () => (await place(server, id)).bun === bun),
    );
    await wide.context.close();
  });
  await step(`${engine}: editor polish`, async () => {
    await open(page, server, `#sted/${id}`);
    await ready(page, id);
    const stamp = editor(page).locator('.gemt');
    check(
      'polish: nothing says Gemt before the first save',
      (await stamp.innerText()).trim() === '',
    );
    check(
      'polish: the Placering header has no coordinates',
      (await editor(page).locator('.kort-hoved:has(h2:text-is("Placering")) .sub').count()) === 0,
    );
    const buns = await editor(page)
      .locator('.bollevalg button')
      .evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect()));
    check(
      'polish: six buns in one row, at least 44px',
      buns.length === 6 &&
        buns.every(
          box => Math.abs(box.top - buns[0].top) < 1 && box.width >= 43.5 && box.height >= 43.5,
        ),
      JSON.stringify(buns.map(box => [Math.round(box.top), Math.round(box.width)])),
    );
    const names = await editor(page).locator('.besog-liste button.rad .navn').allInnerTexts();
    check(
      'polish: visit rows show the long date with the year',
      names.length > 0 && names.every(text => /^\d{1,2}\. [a-zæøå]+ \d{4}$/i.test(text)),
      names.join(' | '),
    );
    const bun = (await place(server, id)).bun;
    const idle = editor(page).locator('.bollevalg button[aria-pressed="false"]').first();
    await idle.click();
    check(
      'polish: Gemt and the time show after a save',
      await poll(async () => /^Gemt \d{2}[.:]\d{2}$/.test((await stamp.innerText()).trim())),
      await stamp.innerText(),
    );
    const udgiv = editor(page).locator('.top .udgiv-knap');
    check(
      'polish: Udgiv waits in the head beside Gemt',
      (await poll(() => udgiv.isVisible())) && (await udgiv.innerText()) === 'Udgiv',
    );
    check(
      'polish: a save publishes nothing',
      (await page.locator('.udgiv-ark').count()) === 0 &&
        (await callAsMember(server, 'hjem')).udgivet === null,
    );
    await undo(page);
    check(
      'polish: the undo is applied',
      await poll(async () => (await place(server, id)).bun === bun),
    );
    check(
      'polish: the stamp survives the rebuild after an undo',
      await poll(
        async () =>
          (await editor(page)
            .locator('.bollevalg button')
            .nth(bun - 1)
            .getAttribute('aria-pressed')) === 'true' &&
          /^Gemt \d{2}[.:]\d{2}$/.test((await editor(page).locator('.gemt').innerText()).trim()),
      ),
    );
  });
}
