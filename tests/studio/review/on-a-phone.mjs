import { check, newPage, open, setGrades, shared, skaerm, step, value } from './common.mjs';
import { stepUpCase } from './face-id-before-publishing.mjs';

export async function onAPhone() {
  const phone = await newPage(shared.webkitBrowser, shared.server, {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const mobile = phone.page;
  await step('phone: fields and the main button', async () => {
    await open(mobile, shared.server, '#ny');
    await skaerm(mobile, 'ny-sted');
    await mobile.getByRole('button', { name: 'Nyt sted' }).tap();
    const small = async () =>
      mobile.evaluate(() =>
        [...document.querySelectorAll('main input, main textarea, main select')]
          .filter(el => el.getClientRects().length > 0 && el.type !== 'hidden')
          .filter(el => parseFloat(getComputedStyle(el).fontSize) < 16)
          .map(el => `${el.id || el.tagName} ${getComputedStyle(el).fontSize}`),
      );
    const first = await small();
    check('phone: step 1 fields are 16 px or more', first.length === 0, first.join(','));
    await mobile.setViewportSize({ width: 390, height: 440 });
    await mobile.locator('input[aria-label="Søg sted eller bydel"]').focus();
    await mobile.waitForTimeout(150);
    let view = await mobile.evaluate(() => {
      const field = document.activeElement.getBoundingClientRect();
      const button = document.querySelector('#handling .btn').getBoundingClientRect();
      return {
        top: field.top,
        bottom: field.bottom,
        button: button.bottom,
        button0: button.top,
        height: innerHeight,
      };
    });
    check(
      'phone: step 1 keeps the button visible with the keyboard up',
      view.button0 >= 0 && view.button <= view.height + 1,
      JSON.stringify(view),
    );
    check(
      'phone: step 1 keeps the focused field visible',
      view.top >= 0 && view.bottom <= view.height,
      JSON.stringify(view),
    );
    await mobile.locator('#f-navn').focus();
    await mobile.waitForTimeout(150);
    view = await mobile.evaluate(() => {
      const field = document.activeElement.getBoundingClientRect();
      const bar = document.querySelector('#handling').getBoundingClientRect();
      return { top: field.top, bottom: field.bottom, bar: bar.top, height: innerHeight };
    });
    check(
      'phone: a field low on step 1 is not under the bar',
      view.top >= 0 && view.bottom <= view.bar + 1,
      JSON.stringify(view),
    );
    await mobile.setViewportSize({ width: 390, height: 844 });
    await mobile.getByRole('button', { name: 'Nyt sted' }).tap();
    await mobile.fill('input[aria-label="Søg sted eller bydel"]', 'rondo');
    await mobile.locator('ul.valg button.rad').first().tap();
    await mobile.locator('#handling .btn').tap();
    await skaerm(mobile, 'ny-karakterer');
    const sliders = await mobile.evaluate(() =>
      [...document.querySelectorAll('[role="slider"]')].map(el => {
        const rect = el.getBoundingClientRect();
        return `${Math.round(rect.width)}x${Math.round(rect.height)}`;
      }),
    );
    check(
      'phone: the five rows are touch sized',
      sliders.length === 5 && sliders.every(size => Number(size.split('x')[1]) >= 44),
      sliders.join(','),
    );
    await mobile.locator('[role="slider"][aria-label="Bollen"] .b').nth(4).tap();
    check(
      'phone: a tap on a bun sets it',
      (await value(mobile, 'Bollen')) === '5',
      await value(mobile, 'Bollen'),
    );
    await mobile.locator('[role="slider"][aria-label="Bollen"] .b').nth(4).tap();
    check(
      'phone: a second tap makes it a half',
      (await value(mobile, 'Bollen')) === '4.5',
      await value(mobile, 'Bollen'),
    );
    await setGrades(mobile, { Osten: 5, Smørret: 5, Kaffen: 4, 'Det søde': 5 });
    await mobile.locator('#handling .btn').tap();
    await skaerm(mobile, 'ny-detaljer');
    const detailSmall = await small();
    check(
      'phone: step 3 fields are 16 px or more',
      detailSmall.length === 0,
      detailSmall.join(','),
    );
    await mobile.setViewportSize({ width: 390, height: 440 });
    await mobile.locator('#f-ostetype').focus();
    await mobile.waitForTimeout(150);
    view = await mobile.evaluate(() => {
      const field = document.activeElement.getBoundingClientRect();
      const bar = document.querySelector('#handling').getBoundingClientRect();
      const button = document.querySelector('#handling .btn').getBoundingClientRect();
      return {
        top: field.top,
        bottom: field.bottom,
        bar: bar.top,
        button: button.bottom,
        height: innerHeight,
      };
    });
    check(
      'phone: step 3 keeps the button visible with the keyboard up',
      view.button <= view.height + 1,
      JSON.stringify(view),
    );
    check(
      'phone: step 3 keeps the focused field above the bar',
      view.top >= 0 && view.bottom <= view.bar + 1,
      JSON.stringify(view),
    );
    await mobile.setViewportSize({ width: 390, height: 844 });
    await mobile.locator('#handling .btn').tap();
    await skaerm(mobile, 'ny-udgiv');
    const side = await mobile.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    check('phone: step 4 does not scroll sideways', side <= 0, side);
  });
  const phoneViolations = await mobile.evaluate(() => window.violations);
  check('phone: no policy violations', phoneViolations.length === 0, phoneViolations.join(' | '));
  check(
    'phone: no console or network errors',
    phone.problems.length === 0,
    phone.problems.join(' | '),
  );
  await phone.context.close();
  await stepUpCase();
}
