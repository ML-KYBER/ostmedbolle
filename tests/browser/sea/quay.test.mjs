import { wanted } from '../../support/suite.mjs';
import { begin, check, clean, finish, launch, open } from './common.mjs';
import * as captain from './quay/captain.mjs';
import * as left from './quay/left-behind.mjs';
import { legs } from './quay/legs.mjs';
import { menu, menuByKeys } from './quay/menu.mjs';
import { asFast, asLarge } from './quay/size.mjs';
import { tapTheSun } from './quay/sun.mjs';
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
    await plan(session.page, name, session);
    await clean(name, session);
  } catch (error) {
    check(`${name}: ran to the end`, false, error.message.split('\n').slice(0, 3).join(' / '));
  }
  await session.context.close();
};

const COMPUTER = [1440, 900];
const NEW_TIP = { ...MET, told: [] };
const FREIGHT = { ...MET, done: { fyr: {}, hvede: {} } };

const visits = [
  ['voice', {}, voice],
  ['story', { hav: null }, captain.story],
  ['story 320', { hav: null, size: [320, 568] }, captain.story],
  ['story first', { hav: null, size: COMPUTER }, captain.storyFirst],
  ['story first, reduced motion', { hav: null, still: true }, captain.storyFirst],
  ['story on a slow line', { hav: null }, captain.slowStory],
  ['numbers hang', { hav: null }, captain.numbersHang],
  ['numbers hang 320', { hav: null, size: [320, 568] }, captain.numbersHang],
  ['numbers fail', { hav: null, size: COMPUTER }, captain.numbersFail],
  ['later visit', {}, captain.later],
  ['his lines', {}, captain.allHisLines],
  ['his lines on a large phone', { size: [430, 932] }, captain.allHisLines],
  ['his lines on a computer', { size: COMPUTER }, captain.allHisLines],
  ['news', { hav: FREIGHT }, captain.news],
  ['news 320', { hav: FREIGHT, size: [320, 568] }, captain.news],
  ['his call', { hav: FREIGHT }, captain.clearOfName],
  ['his call on a computer', { hav: FREIGHT, size: COMPUTER }, captain.clearOfName],
  ['his call on a phone held sideways', { hav: FREIGHT, size: [844, 390] }, captain.clearOfName],
  ['back from the sea', {}, captain.home],
  ['sun', { hav: NEW_TIP }, tapTheSun],
  ['sun on a phone held sideways', { hav: NEW_TIP, size: [844, 390] }, tapTheSun],
  ['sun on a small phone held sideways', { hav: NEW_TIP, size: [568, 320] }, tapTheSun],
  ['drag', {}, walk.drags],
  ['finger', {}, walk.finger],
  ['arrows', {}, walk.arrows],
  ['Enter after an arrow', { size: COMPUTER }, walk.enterAfterArrow],
  ['Enter after the wheel', { size: COMPUTER }, left.enterAfterWheel],
  ['Enter after a finger', {}, left.enterAfterFinger],
  ['busy tap', {}, left.busyTap],
  ['legs', {}, legs],
  ['legs on a computer', { size: COMPUTER }, legs],
  ['menu', {}, menu],
  ['menu by keys', { size: COMPUTER }, menuByKeys],
  ['steady phone', {}, walk.steady],
  ['steady computer', { size: COMPUTER }, walk.steady],
  ['leaving', {}, walk.leaves],
  ['leaving in two', { size: COMPUTER }, walk.leavesInTwo],
  ['wheel', { size: COMPUTER }, walk.wheel],
  ['keys', { size: COMPUTER }, walk.keys],
  ['rolls in', { size: COMPUTER }, walk.rollsIn],
  ['rolls in, busy page', { size: COMPUTER }, walk.rollsInBusy],
  ['mouse let go elsewhere', { size: COMPUTER }, walk.mouseUpElsewhere],
  ['two fingers', {}, walk.twoFingers],
  ['pinch', {}, walk.pinch],
  ['his size', { size: COMPUTER }, asLarge],
  ['his pace', { size: COMPUTER }, asFast],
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
