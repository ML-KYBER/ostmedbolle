import { setTimeout as sleep } from 'node:timers/promises';
import {
  check,
  shoot,
  open,
  visit,
  cls,
  waitCls,
  stored,
  townShown,
  begin,
  answer,
  heraldSpeaks,
} from './common.mjs';

const welcomeStands = async (page, tag) => {
  check(`${tag} first visit has the class`, await cls(page, 'velkomst'));
  const hidden = await page.evaluate(
    () => getComputedStyle(document.querySelector('.univers-kort')).visibility,
  );
  check(`${tag} no town before the welcome`, hidden === 'hidden', hidden);
  await sleep(3200);
  const word = await page.evaluate(() => {
    const strong = document.querySelector('.velkomst-hej strong').getBoundingClientRect();
    const knap = document.querySelector('.velkomst-vink').getBoundingClientRect();
    const logo = document.querySelector('main > .logo').getBoundingClientRect();
    return {
      strong: strong.height,
      knap: knap.height,
      bottom: knap.bottom,
      h: innerHeight,
      logo: logo.width,
      w: innerWidth,
      text: document.querySelector('.velkomst-hej').textContent,
    };
  });
  check(
    `${tag} title and hint`,
    !/Velkommen til/.test(word.text) && /Bollebyen/.test(word.text) && word.knap >= 48,
    JSON.stringify(word),
  );
  check(`${tag} hint clear of the bottom`, word.bottom <= word.h - 40, JSON.stringify(word));
  check(`${tag} crest is big`, word.logo > Math.min(word.w, word.h) * 0.2, String(word.logo));
  check(`${tag} Bollebyen on one line`, word.strong < 160, String(word.strong));
  await shoot(page, `welcome-${tag}`);
};

const gateAsks = async (page, tag) => {
  await waitCls(page, 'velk-port');
  await page.waitForSelector('.dialogue-knap');
  await sleep(2800);
  const box = await page.evaluate(() => {
    const [yes, no] = [...document.querySelectorAll('.dialogue-knap')].map(k =>
      k.getBoundingClientRect(),
    );
    const dialog = document.querySelector('.dialogue');
    return {
      same:
        Math.abs(yes.width - no.width) < 1 &&
        Math.abs(yes.height - no.height) < 1 &&
        Math.abs(yes.top - no.top) < 1,
      focus: document.activeElement === dialog,
      text: dialog.textContent,
      barrierDown: !document.querySelector('.vp-bom').classList.contains('oppe'),
    };
  });
  check(`${tag} equal buttons, none focused`, box.same && box.focus, JSON.stringify(box));
  check(
    `${tag} the card's words`,
    /Må vi tælle med\?/.test(box.text) &&
      /Ja tak/.test(box.text) &&
      /Nej tak/.test(box.text) &&
      /Læs mere/.test(box.text),
  );
  check(`${tag} barrier down while asking`, box.barrierDown);
};

const gateScene = async (page, tag) => {
  const gate = await page.evaluate(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const walker = rect('.bollenaut');
    const barrier = rect('.vp-bom');
    const taeller = rect('.vp-taeller');
    const dialog = rect('.dialogue');
    const crest = rect('main > .logo');
    const portrait = document.querySelector('.dialogue-medalje');
    const body = document.querySelector('.dialogue-krop');
    const ground = rect('.gade-jord');
    const place = (dialog, taeller) => {
      if (document.documentElement.classList.contains('velk-hoej')) return 'top';
      return dialog.left > taeller.right - 4 ? 'beside' : 'above';
    };
    return {
      walkerIn: walker.left >= 0 && walker.right <= innerWidth,
      walkerClear: walker.right <= barrier.left + barrier.width * 0.15,
      taellerIn: taeller.right <= innerWidth && taeller.left >= 0,
      clearOfBox: [walker, barrier, taeller].every(
        part =>
          part.bottom <= dialog.top + 4 ||
          part.top >= dialog.bottom - 4 ||
          part.right <= dialog.left + 4 ||
          part.left >= dialog.right - 4,
      ),
      belowCrest: Math.min(walker.top, barrier.top, taeller.top) >= crest.bottom - 4,
      boxUnderCrest:
        dialog.top >= crest.bottom - 4 || document.documentElement.classList.contains('velk-hoej'),
      place: place(dialog, taeller),
      groundStill: Math.abs(ground.top - (innerHeight - ground.height)) <= 2,
      noPortrait: !portrait || getComputedStyle(portrait).display === 'none',
      noScroll: body.scrollHeight <= body.clientHeight + 1,
      dialog: Math.round(dialog.height),
    };
  });
  check(
    `${tag} Bollenaut, barrier and Taelleren fully visible`,
    gate.walkerIn && gate.walkerClear && gate.taellerIn && gate.clearOfBox && gate.belowCrest,
    JSON.stringify(gate),
  );
  check(`${tag} no portrait double at the gate`, gate.noPortrait, JSON.stringify(gate));
  if (tag !== 'iphone-320')
    check(`${tag} whole question without scrolling`, gate.noScroll, JSON.stringify(gate));
  check(
    `${tag} the box stays under the crest or the crest steps aside`,
    gate.boxUnderCrest,
    JSON.stringify(gate),
  );
  if (tag !== 'iphone-320')
    check(
      `${tag} the ground stays put while Taelleren asks`,
      gate.groundStill,
      JSON.stringify(gate),
    );
  check(`${tag} nothing sent before an answer`, page.stat.length === 0, page.stat.join());
  await shoot(page, `gate-${tag}`);
};

const giveAnswer = async (page, tag, outcome, phone) => {
  if (outcome === 'escape') await page.keyboard.press('Escape');
  else await answer(page, outcome, phone).catch(() => {});
  if (outcome === 'escape')
    check(
      `${tag} escape sends nothing`,
      page.stat.length === 0 && (await stored(page, 'bmo-samtykke')) === null,
    );
  await waitCls(page, 'velk-rejs');
  const arrows = await page.evaluate(() =>
    [...document.querySelectorAll('.gade-pil')].map(arrow =>
      Math.max(0, ...arrow.getAnimations().map(({ effect }) => effect.getTiming().delay)),
    ),
  );
  check(
    `${tag} both arrows come up together`,
    arrows.length === 2 && arrows[0] === arrows[1],
    arrows.join(),
  );
  await sleep(1100);
};

const townAfterTheGate = async (page, tag, outcome) => {
  await shoot(page, `reveal-${tag}`);
  await page.waitForSelector('.dialogue-navn', { timeout: 15000 });
  await heraldSpeaks(page, 15000);
  await sleep(2600);
  const town = await townShown(page);
  check(
    `${tag} town in place`,
    town.visible && town.walkerVisible && !town.busy && !town.welcome && town.layers === 0,
    JSON.stringify(town),
  );
  const place = await page.evaluate(() => {
    const walker = document.querySelector('.bollenaut').getBoundingClientRect();
    const door = document.querySelector('a.uk.port').getBoundingClientRect();
    return {
      walker: walker.left + walker.width / 2,
      door: door.left + door.width / 2,
      bottom: walker.bottom,
      h: innerHeight,
      jord: innerHeight - document.querySelector('.gade-jord').getBoundingClientRect().top,
    };
  });
  check(
    `${tag} walker at the castle gate`,
    Math.abs(place.walker - place.door) < Math.max(60, place.door * 0.25) &&
      place.bottom <= place.h - place.jord + 20,
    JSON.stringify(place),
  );
  check(
    `${tag} class gone, flag stored`,
    !(await cls(page, 'velkomst')) && (await stored(page, 'bmo-by')) === '1',
  );
  check(`${tag} herald asked`, (await stored(page, 'bmo-herold')) === '1');
  const sent = await stored(page, 'bmo-samtykke');
  if (outcome === 'ja') check(`${tag} ja stored`, /"valg":"ja"/.test(sent));
  if (outcome === 'nej') check(`${tag} nej stored`, /"valg":"nej"/.test(sent));
  if (outcome === 'escape') check(`${tag} escape stored nothing`, sent === null);
  if (outcome === 'nej' || outcome === 'escape')
    check(`${tag} nothing sent`, page.stat.length === 0, page.stat.join());
  await shoot(page, `herald-${tag}`);
};

const walk = async (browser, tag, options, setup, outcome, phone) => {
  const page = await open(browser, options, setup);
  await visit(page);
  await welcomeStands(page, tag);
  await begin(page, 'button', phone);
  await gateAsks(page, tag);
  await gateScene(page, tag);
  await giveAnswer(page, tag, outcome, phone);
  await townAfterTheGate(page, tag, outcome);
  return page;
};

export { walk };
