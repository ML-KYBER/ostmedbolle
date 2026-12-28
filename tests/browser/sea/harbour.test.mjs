import { wanted } from '../../support/suite.mjs';
import { begin, check, clean, finish, launch, open, seaTools } from './common.mjs';
import { clearOfLand, landing } from './harbour/camera.mjs';
import { castOff, comeHome } from './harbour/films.mjs';
import { alongside, findsWay, solid } from './harbour/jetties.mjs';

const PHONE = [390, 844];
const SEEN = { trips: 3, met: true, told: ['nat', 'styr'], done: { fyr: {}, ost: {} } };

const run = async (browser, name, options, plan) => {
  if (!wanted(name)) return;
  const session = await open(browser, { store: { 'bmo-hav': SEEN }, ...options });
  try {
    await plan(session.page, name, seaTools(session.page));
    await clean(name, session);
  } catch (error) {
    check(`${name}: ran to the end`, false, error.message.split('\n').slice(0, 3).join(' / '));
  }
  await session.context.close();
};

const atSea = plan => async (page, name, tools) => {
  await tools.cast();
  await plan(page, name, tools);
};

for (const engine of ['chromium', 'webkit']) {
  begin(engine);
  const browser = await launch(engine);
  await Promise.all([
    run(browser, 'casting off', {}, castOff),
    run(browser, 'casting off on a phone', { size: PHONE }, castOff),
    run(browser, 'home', {}, comeHome),
    run(browser, 'home on a phone at night', { size: PHONE, night: true }, comeHome),
  ]);
  await Promise.all([
    run(browser, 'jetties', {}, atSea(solid)),
    run(browser, 'landings', {}, atSea(alongside)),
    run(browser, 'autopilot', {}, atSea(findsWay)),
    run(browser, 'camera', {}, atSea(clearOfLand)),
    run(browser, 'ashore', {}, atSea(landing)),
  ]);
  await browser.close();
}
finish();
