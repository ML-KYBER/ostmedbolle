import { wanted } from '../../support/suite.mjs';
import { begin, check, clean, finish, launch, open } from './common.mjs';
import { home, later, news, slowStory, story, storyFirst } from './quay/captain.mjs';
import { voice } from './quay/voice.mjs';
import * as walk from './quay/walk.mjs';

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

const COMPUTER = [1440, 900];
const FREIGHT = { ...MET, done: { fyr: {}, hvede: {} } };

const visits = [
  ['voice', {}, voice],
  ['story', { hav: null }, story],
  ['story 320', { hav: null, size: [320, 568] }, story],
  ['story first', { hav: null, size: COMPUTER }, storyFirst],
  ['story first, reduced motion', { hav: null, still: true }, storyFirst],
  ['story on a slow line', { hav: null }, slowStory],
  ['later visit', {}, later],
  ['news', { hav: FREIGHT }, news],
  ['news 320', { hav: FREIGHT, size: [320, 568] }, news],
  ['back from the sea', {}, home],
  ['drag', {}, walk.drags],
  ['finger', {}, walk.finger],
  ['arrows', {}, walk.arrows],
  ['steady phone', {}, walk.steady],
  ['steady computer', { size: COMPUTER }, walk.steady],
  ['leaving', {}, walk.leaves],
  ['leaving in two', { size: COMPUTER }, walk.leavesInTwo],
  ['wheel', { size: COMPUTER }, walk.wheel],
  ['keys', { size: COMPUTER }, walk.keys],
  ['rolls in', { size: COMPUTER }, walk.rollsIn],
  ['mouse let go elsewhere', { size: COMPUTER }, walk.mouseUpElsewhere],
  ['two fingers', {}, walk.twoFingers],
  ['pinch', {}, walk.pinch],
  ['pace', { size: COMPUTER }, walk.pace],
  ['behind a card', { size: COMPUTER }, walk.behindCards],
  ['behind the talk', { size: COMPUTER }, walk.behindTalk],
  ['reduced motion', { still: true }, walk.calm],
];

const inLanes = async (browser, count = 3) => {
  const queue = [...visits];
  const lane = async () => {
    while (queue.length) await run(browser, ...queue.shift());
  };
  await Promise.all(Array.from({ length: count }, lane));
};

for (const engine of ['chromium', 'webkit']) {
  begin(engine);
  const browser = await launch(engine);
  await inLanes(browser, Number(process.env.LANES) || 3);
  await browser.close();
}
finish();
