import { h } from '../core/dom.js';
import { get } from '../core/api-client.js';
import { placeCard } from '../places/place-card.js';
import { scoresOf } from './score-rule.js';
import { normaliseLink, priceOrNull } from './typed-values.js';

export function basePlace(draft) {
  const ny = draft.sted?.ny;
  return {
    navn: draft.sted?.navn ?? ny?.navn ?? '',
    by: draft.sted?.by ?? ny?.by ?? '',
    bun: ny?.bun ?? 1,
    lukket: 0,
    besog: [],
  };
}

export function previewPlace(ctx) {
  const { draft } = ctx;
  const place = ctx.place ?? basePlace(draft);
  const { karakterer, detaljer } = draft;
  const { bmo, kit } = scoresOf(karakterer);
  const visit = {
    dato: detaljer.dato,
    ...Object.fromEntries(
      Object.entries(karakterer).filter(([, value]) => typeof value === 'number'),
    ),
    bmo,
    kit,
    ostetype: detaljer.ostetype.trim() || null,
    pris: priceOrNull(detaljer.pris),
    prisKit: priceOrNull(detaljer.prisKit),
    link: normaliseLink(detaljer.link)?.link ?? null,
  };
  const earlier = (place.besog ?? []).filter(item => !item.skjult);
  return {
    ...place,
    navn: place.navn || (draft.sted?.ny ? 'Nyt sted' : 'Vælg et sted'),
    besog: [visit, ...earlier].sort((a, b) => b.dato.localeCompare(a.dato)),
  };
}

export async function loadPlace(ctx) {
  const id = ctx.draft.sted?.id;
  if (!id) return;
  let loaded;
  try {
    loaded = (await get('sted', { id })).sted;
  } catch {
    return;
  }
  if (!ctx.alive || ctx.draft.sted?.id !== id) return;
  ctx.place = loaded;
  ctx.onPlace?.();
}

export function previewAside(ctx, live = true) {
  const holder = h('div');
  const paint = () => holder.replaceChildren(placeCard(previewPlace(ctx)));
  ctx.onPlace = paint;
  if (live) ctx.repaint.push(paint);
  paint();
  loadPlace(ctx);
  return h('aside.live', h('h2', 'Sådan ser det ud på kortet'), holder);
}
