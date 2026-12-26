import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { RESULTS } from '../paths.mjs';
import { openVisitor } from '../visitor.mjs';

export const SHOTS = path.join(RESULTS, 'simulator');

const visitors = new WeakMap();

export const tag = label => label.split(' ')[0];

export const picture = async (page, name) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
};

/** A visitor's empty page. `init` holds scripts that run before the page's own. */
export const openBakery = async (browser, address, options = {}) => {
  const { init, ...rest } = options;
  const visitor = await openVisitor(browser, address, rest);
  for (const script of [init ?? []].flat()) await visitor.context.addInitScript(script);
  visitors.set(visitor.page, visitor);
  return visitor;
};

export const quietCheck = check => async (page, label) => {
  const { violations, troubles } = visitors.get(page);
  const broken = await violations();
  check(`${label}: no csp violations`, broken.length === 0, broken.join(' | '));
  check(`${label}: no errors`, troubles.length === 0, troubles.join(' | '));
};
