const { check, open, clean } = require('./hav_lib.cjs');

const PHONE = [390, 844];
const MET = { 'bmo-hav': { trips: 1, met: true } };

const run = async (browser, name, options, plan) => {
  const session = await open(browser, { size: PHONE, ...options });
  try {
    await plan(session.page);
    await clean(name, session);
  } catch (error) {
    check(`${name}: ran to the end`, false, error.message.split('\n')[0]);
  }
  await session.context.close();
};

const bubble = page => page.locator('.kaj-raab span');
const story = (page, wait) =>
  page
    .waitForSelector('.dialogue-valg button', { timeout: wait })
    .then(() => true)
    .catch(() => false);
const fromCaptain = page =>
  page.evaluate(
    () =>
      document.querySelector('.kaj-helt').getBoundingClientRect().x -
      document.querySelector('.t-kaptajn').getBoundingClientRect().x,
  );

const shown = (browser, size) => {
  const label = `call ${size.join('x')}`;
  return run(browser, label, { size }, async page => {
    await bubble(page).waitFor();
    await page.waitForFunction(() =>
      document
        .querySelector('.kaj-raab span')
        .getAnimations()
        .every(
          animation =>
            animation.playState === 'finished' ||
            animation.effect.getTiming().iterations === Infinity,
        ),
    );
    const box = await bubble(page).boundingBox();
    check(
      `${label}: the bubble is inside the screen`,
      box.x >= 0 && box.y >= 0 && box.x + box.width <= size[0] && box.y + box.height <= size[1],
      JSON.stringify(box),
    );
  });
};

const byItself = browser =>
  run(browser, 'call, nobody touches', {}, async page => {
    check('call: the story opens by itself within 9 s', await story(page, 9000));
  });

const stopped = (browser, name, act, options = {}) =>
  run(browser, name, options, async page => {
    await bubble(page).waitFor();
    await act(page);
    check(`${name}: the story does not open by itself`, !(await story(page, 9000)));
  });

const tapLeft = browser =>
  run(browser, 'call, tap on the sky', {}, async page => {
    await bubble(page).waitFor();
    const before = await fromCaptain(page);
    await page.mouse.click(PHONE[0] * 0.08, PHONE[1] * 0.3);
    check('call: a tap far left stops the walk to the captain', !(await story(page, 9000)));
    const after = await fromCaptain(page);
    check('call: and sends the bun left', after < before - 10, `${before} -> ${after}`);
  });

const met = browser =>
  run(browser, 'call, captain already met', { store: MET }, async page => {
    await page.waitForSelector('.kaj-stop button');
    const opened = await story(page, 6000);
    check(
      'call: nothing of it once the captain is met',
      !opened && !(await bubble(page).isVisible()),
    );
  });

const calls = browser =>
  Promise.all([
    shown(browser, PHONE),
    shown(browser, [320, 568]),
    byItself(browser),
    tapLeft(browser),
    stopped(browser, 'call, a key press', page => page.keyboard.press('Tab')),
    stopped(browser, 'call, reduced motion', () => {}, { still: true }),
    met(browser),
  ]);

module.exports = { calls };
