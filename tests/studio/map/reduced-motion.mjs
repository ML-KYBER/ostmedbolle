import {
  FAR,
  START,
  centerOf,
  check,
  eventually,
  mountPicker,
  near,
  newPage,
  open,
  step,
} from './common.mjs';

export async function motionSuite(engine, server, browser) {
  const calm = await newPage(browser, server, { reducedMotion: 'reduce' });
  await step(`${engine}: reduced motion`, async () => {
    await open(calm.page, server, '#hjem');
    await mountPicker(calm.page, START);
    await calm.page.evaluate(() => {
      window.frames = 0;
      window.picker.map.on('move', () => (window.frames += 1));
    });
    await calm.page.evaluate(point => window.picker.setPoint(point), FAR);
    check(
      `${engine}: reduced motion jumps at once`,
      near(await centerOf(calm.page), FAR, 1e-6),
      JSON.stringify(await centerOf(calm.page)),
    );
    await calm.page.waitForTimeout(700);
    check(
      `${engine}: reduced motion makes one move and no fly`,
      (await calm.page.evaluate(() => window.frames)) === 1,
      await calm.page.evaluate(() => window.frames),
    );
  });
  await calm.context.close();
  const lively = await newPage(browser, server);
  await step(`${engine}: normal motion glides`, async () => {
    await open(lively.page, server, '#hjem');
    await mountPicker(lively.page, START);
    await lively.page.evaluate(point => window.picker.setPoint(point), FAR);
    check(`${engine}: normal motion does not jump`, !near(await centerOf(lively.page), FAR, 1e-6));
    check(
      `${engine}: normal motion arrives`,
      await eventually(async () => near(await centerOf(lively.page), FAR, 1e-6), 5000),
    );
  });
  await lively.context.close();
}
