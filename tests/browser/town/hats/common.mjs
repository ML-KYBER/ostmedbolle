import { setTimeout as sleep } from 'node:timers/promises';
import { siteAddress } from '../../../support/server.mjs';
import { filmOver } from '../../../support/town/house-film.mjs';
import { standStill, walkToDoor } from '../../../support/town/walk.mjs';
import { createSuite } from '../../../support/suite.mjs';
import { openVisitor } from '../../../support/visitor.mjs';

export const BASE = await siteAddress();
export const { check, begin, finish } = createSuite();
export const IDS = ['fest', 'bager', 'nisse', 'viking', 'ost', 'krone'];

const prepare = dusk => {
  if (dusk)
    document.addEventListener('DOMContentLoaded', () =>
      document.documentElement.classList.add('dusk'),
    );
};

/** The front page for a returning visitor, with whatever `seed` says is stored. */
export const fresh = async (browser, options, extra = {}) => {
  const visitor = await openVisitor(browser, BASE, {
    device: { ...options, serviceWorkers: 'block' },
    store: { 'bmo-herold': '1', ...extra.seed },
    dark: extra.dark,
  });
  const { context, page, troubles } = visitor;
  await context.addInitScript(prepare, Boolean(extra.dusk));
  page.errors = troubles;
  page.requests = [];
  page.bank = (extra.seed || {})['bmo-ostebank'];
  page.on('request', r => r.frame() === page.mainFrame() && page.requests.push(r.url()));
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.gade .uk');
  await sleep(1500);
  return { context, page };
};

export const stand = async page => {
  await walkToDoor(page, '.h-kiosk');
  await standStill(page, { quiet: 900 });
};

export const spotless = async (name, page) =>
  check(
    name,
    page.errors.length === 0 && (await page.evaluate(() => window.__violations.length)) === 0,
    page.errors.join('|'),
  );

export const resetBank = page =>
  page.bank === undefined
    ? null
    : page.evaluate(bank => localStorage.setItem('bmo-ostebank', bank), page.bank);

export const openCard = async page => {
  await resetBank(page);
  await page.evaluate(() => document.querySelector('.h-kiosk').click());
  await page.waitForSelector('#kiosk:not([hidden])');
  await filmOver(page);
  await sleep(850);
};

export const escape = async page => {
  await page.keyboard.press('Escape');
  await sleep(100);
  await filmOver(page);
};

export const ui = page =>
  page.evaluate(() => {
    const text = selector => document.querySelector(selector)?.textContent.trim() ?? null;
    const knap = document.querySelector('.kiosk-knap');
    const hats = {};
    for (const b of document.querySelectorAll('.kiosk-hat'))
      hats[b.dataset.hat] = {
        label: b.getAttribute('aria-label'),
        stand: b.querySelector('.kiosk-stand').textContent.trim(),
        picked: b.getAttribute('aria-pressed'),
      };
    return {
      bank: text('.kiosk-ost'),
      knap: knap.textContent.trim(),
      off: knap.disabled,
      vej: [...document.querySelectorAll('.kiosk-vej span')].map(s => s.textContent),
      sagt: text('.kiosk-sagt'),
      hats,
      worn: localStorage.getItem('bmo-hat'),
      owned: localStorage.getItem('bmo-hatte'),
      cheese: localStorage.getItem('bmo-ostebank'),
      streetHat: document.querySelector('.bollenaut .krop .hat')?.getAttribute('href') ?? null,
      focus: document.activeElement.className || document.activeElement.tagName,
    };
  });

export const pick = (page, id) => page.click(`.kiosk-hat[data-hat="${id}"]`);
