import { wanted } from '../../support/suite.mjs';
import { begin, check, clean, finish, launch, open } from './common.mjs';
import { voice } from './quay/voice.mjs';

const PHONE = [390, 844];
const MET = { trips: 2, met: true, told: ['nat'], done: { fyr: {} } };

const run = async (browser, name, options, plan) => {
  if (!wanted(name)) return;
  const { hav = MET, ...rest } = options;
  const store = hav ? { 'bmo-hav': hav } : {};
  const session = await open(browser, { size: PHONE, store, ...rest });
  try {
    await session.page.waitForSelector('.kaj-stop button');
    await plan(session.page, name);
    await clean(name, session);
  } catch (error) {
    check(`${name}: ran to the end`, false, error.message.split('\n').slice(0, 3).join(' / '));
  }
  await session.context.close();
};

for (const engine of ['chromium', 'webkit']) {
  begin(engine);
  const browser = await launch(engine);
  await run(browser, 'voice', {}, voice);
  await browser.close();
}
finish();
