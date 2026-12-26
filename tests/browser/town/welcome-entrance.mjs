import { setTimeout as sleep } from 'node:timers/promises';
import {
  check,
  open,
  done,
  visit,
  cls,
  waitCls,
  stored,
  townShown,
  begin,
  answer,
  heraldSpeaks,
} from './welcome-lib.mjs';

const startSampling = page =>
  page.evaluate(() => {
    const walker = document.querySelector('.bollenaut');
    const ground = document.querySelector('.gade-jord');
    const section = document.querySelector('.gade');
    window.__walk = [];
    window.__falder = false;
    new MutationObserver(() => {
      if (walker.classList.contains('velk-falder')) window.__falder = true;
    }).observe(walker, { attributes: true, attributeFilter: ['class'] });
    const gate = section.querySelector('.univers-kort .uk');
    const shares = { hus: 0.8125, 'park-ven': 1.52 };
    const kind = Object.keys(shares).find(name => gate.classList.contains(name));
    const share = shares[kind] ?? 0.5;
    window.__home = () => gate.getBoundingClientRect().left + gate.offsetWidth * share;
    window.__tick = setInterval(() => {
      const box = walker.getBoundingClientRect();
      window.__walk.push({
        l: box.left,
        r: box.right,
        c: box.left + box.width / 2,
        o: parseFloat(getComputedStyle(walker).opacity),
        top: box.top,
        g: ground.getBoundingClientRect().top,
        rejs: document.documentElement.classList.contains('velk-rejs'),
        bom: Boolean(document.querySelector('.vp-bom.oppe')),
        ask: Boolean(document.querySelector('.dialogue')),
        town:
          getComputedStyle(document.querySelector('.univers-kort > li')).visibility === 'visible',
      });
    }, 50);
  });

const stopSampling = page =>
  page.evaluate(() => {
    clearInterval(window.__tick);
    return { samples: window.__walk, falder: window.__falder, home: window.__home() };
  });

const walkerSeen = (tag, run, size) => {
  const seen = run.samples.findIndex(
    sample => sample.o > 0.05 && sample.r > 0 && sample.l < size.w,
  );
  const list = seen < 0 ? [] : run.samples.slice(seen);
  check(`${tag} walker seen`, list.length > 10, String(list.length));
  const inside = list.findIndex(sample => sample.l >= -1);
  const rest = inside < 0 ? [] : list.slice(inside);
  check(
    `${tag} never leaves the screen`,
    rest.length > 10 &&
      rest.every(
        sample =>
          sample.l >= -1 && sample.r <= size.w + 1 && sample.top >= 0 && sample.top < size.h,
      ),
    JSON.stringify(rest.find(sample => sample.l < -1 || sample.r > size.w + 1 || sample.top < 0)),
  );
  return list;
};

const neverDropsIn = (tag, list) => {
  let low = Infinity;
  let worst = 0;
  let rawLow = Infinity;
  let rawWorst = 0;
  for (const sample of list) {
    const rel = sample.top - sample.g;
    low = Math.min(low, rel);
    worst = Math.max(worst, rel - low);
    rawLow = Math.min(rawLow, sample.top);
    rawWorst = Math.max(rawWorst, sample.top - rawLow);
  }
  check(`${tag} never comes down from above (on the ground)`, worst <= 12, String(worst));
  const lifted = list.some(sample => Math.abs(sample.g - list[0].g) > 2);
  if (!lifted)
    check(`${tag} never comes down from above (screen)`, rawWorst <= 12, String(rawWorst));
};

const stepsHome = (tag, run, list, reduced) => {
  let back = 0;
  for (let index = 1; index < list.length; index++)
    back = Math.min(back, list[index].c - list[index - 1].c);
  check(`${tag} never walks left`, back >= -2, String(back));
  check(`${tag} no falling class`, run.falder === false);
  const end = list[list.length - 1];
  check(
    `${tag} ends on the town spot`,
    Math.abs(end.c - run.home) <= 6 && end.town,
    JSON.stringify({ end, home: run.home }),
  );
  const steps = new Set(
    list.filter(sample => sample.c > 0).map(sample => Math.round(sample.c / 4)),
  );
  if (reduced) check(`${tag} no walking frames`, steps.size <= 3, String(steps.size));
  else check(`${tag} walks in steps`, steps.size > 8, String(steps.size));
};

const judge = (tag, run, size, reduced) => {
  const list = walkerSeen(tag, run, size);
  neverDropsIn(tag, list);
  stepsHome(tag, run, list, reduced);
};

const skip = async (page, how, size, phone) => {
  const [when, mode] = how.split('-');
  if (when === 'walk') await sleep(1300);
  if (when === 'mid') {
    await waitCls(page, 'velk-rejs');
    await sleep(600);
  }
  if (mode === 'key') await page.keyboard.press('x');
  else if (mode === 'tap') {
    if (phone) await page.touchscreen.tap(size.w - 8, size.h / 2);
    else await page.mouse.click(size.w - 8, size.h / 2);
  }
};

export const entrance = async (browser, tag, options, setup, phone, how = 'none') => {
  const page = await open(browser, options, setup);
  await visit(page);
  await sleep(3200);
  const size = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  await begin(page, 'button', phone);
  await waitCls(page, 'velk-port');
  await startSampling(page);
  if (!setup.consent) {
    await page.waitForSelector('.dialogue-knap');
    await answer(page, 'nej', phone).catch(() => {});
  }
  await skip(page, how, size, phone);
  await heraldSpeaks(page, 20000);
  await sleep(1200);
  const run = await stopSampling(page);
  if (how === 'none') judge(tag, run, size, setup.reduced);
  const out = await page.evaluate(() => {
    const box = document.querySelector('.bollenaut').getBoundingClientRect();
    return { c: box.left + box.width / 2, b: box.bottom };
  });
  const town = await townShown(page);
  check(
    `${tag} town up and flag stored`,
    town.visible &&
      !town.busy &&
      town.layers === 0 &&
      !(await cls(page, 'velkomst')) &&
      (await stored(page, 'bmo-by')) === '1',
    JSON.stringify(town),
  );
  check(
    `${tag} stands on his spot`,
    Math.abs(out.c - run.home) <= 6,
    JSON.stringify([out, run.home]),
  );
  await done(page);
  return out;
};
