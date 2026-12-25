import { CHEESES } from '../bag/bake/options.js';
import { score } from '../bag/bake/rules.js';
import { decodeSeed, hasSeed } from '../bag/bake/seed.js';
import { CHEESE_KINDS } from './tower-data.js';

const TOP_GRADE = 6;
const CHEESE_KIND_OF = {
  mild: 'mild',
  lagret: 'aged',
  ekstra: 'aged',
  gammel: 'aged',
  vegansk: 'vegan',
};

const share = grade => Math.min(1, Math.max(0, grade / TOP_GRADE));

const stored = key => {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  } catch {
    return null;
  }
};

const guestFrom = value => {
  const seed = typeof value === 'string' ? value : value?.seed;
  if (typeof seed !== 'string' || !hasSeed(seed)) return null;
  const choices = decodeSeed(seed);
  const result = score(choices);
  const cheese = CHEESE_KIND_OF[CHEESES[choices.cheese]?.id] ?? 'mild';
  return {
    key: seed,
    total: result.total,
    sculpture: {
      height: share(result.bolle),
      butter: share(result.smor),
      cheese: share(result.ost),
      kind: CHEESE_KINDS.indexOf(cheese),
      holes: false,
      tag: false,
      cloth: false,
      earlier: null,
    },
  };
};

export const showOwnTraces = (stage, niches) => {
  const flagged = new Set();
  let guestKey = null;
  let guestSlot = -1;

  const refresh = () => {
    const rated = stored('bmo-bedom');
    for (const niche of niches) {
      const on = Boolean(rated && typeof rated === 'object' && Object.hasOwn(rated, niche.slug));
      if (on === flagged.has(niche.index)) continue;
      stage.flag(niche.index, on);
      if (on) flagged.add(niche.index);
      else flagged.delete(niche.index);
    }
    const guest = guestFrom(stored('bmo-bag'));
    if ((guest?.key ?? null) === guestKey) return;
    guestKey = guest?.key ?? null;
    guestSlot = stage.guest(guest ? guest.sculpture : null, guest?.total);
  };

  refresh();
  addEventListener('storage', refresh);
  addEventListener('pageshow', refresh);
  return { refresh, flags: () => flagged.size, guestSlot: () => guestSlot };
};
