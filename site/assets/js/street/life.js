import { createWorld } from './world.js';
import { setupPassers } from './passers.js';
import { setupPigeons } from './pigeons.js';
import { setupCat } from './cat.js';
import { setupWind } from './wind.js';
import { setupFeel } from './feel.js';

const TIMED = ['cykel', 'maage', 'vind', 'saet'];

export function setupLife(ctx) {
  const { section, strip, calm } = ctx;
  if (calm.matches || !strip.querySelector('.univers-kort')) return { dispose() {} };
  const world = createWorld(ctx);
  const sprite =
    section.querySelector('use[href*="kvarter.svg"]')?.getAttribute('href').split('#')[0] ||
    'assets/kvarter.svg';
  const things = {
    ...setupPassers(world, sprite),
    ...setupPigeons(world),
    ...setupCat(world),
    ...setupWind(world),
    ...setupFeel(world, ctx.layer),
  };
  const onAsk = event => {
    const name = event.detail;
    if (TIMED.includes(name) ? world.quiet() : world.live()) things[name]?.show?.();
  };
  section.addEventListener('street:life', onAsk);
  return {
    dispose() {
      section.removeEventListener('street:life', onAsk);
      for (const thing of Object.values(things)) thing.dispose();
      world.dispose();
    },
  };
}
