import { h, clear } from './dom.js';
import { get } from './api-client.js';
import { number } from './format.js';
import { setActionBar } from './shell.js';
import { bunRating } from './bun-rating.js';
import { placeCard } from './place-card.js';
import { bmoScore, kitScore, normaliseLink, parseDecimal } from './score-rule.js';
import { changed, clearError, nextButton } from './review-flow.js';

const GRADES = [
  ['bolle', 'Bollen'],
  ['ost', 'Osten'],
  ['smor', 'Smørret'],
  ['kaffe', 'Kaffen'],
  ['sodt', 'Det søde'],
];

function basePlace(draft) {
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
  const price = text => {
    const value = parseDecimal(text);
    return Number.isFinite(value) ? value : null;
  };
  const base = ['bolle', 'smor', 'ost'].every(key => typeof karakterer[key] === 'number');
  const all = base && ['kaffe', 'sodt'].every(key => typeof karakterer[key] === 'number');
  const visit = {
    dato: detaljer.dato,
    ...Object.fromEntries(
      Object.entries(karakterer).filter(([, value]) => typeof value === 'number'),
    ),
    bmo: base ? bmoScore(karakterer) : null,
    kit: all ? kitScore(karakterer) : null,
    ostetype: detaljer.ostetype.trim() || null,
    pris: price(detaljer.pris),
    prisKit: price(detaljer.prisKit),
    link: normaliseLink(detaljer.link)?.link ?? null,
  };
  const earlier = (place.besog ?? []).filter(item => !item.skjult);
  return {
    ...place,
    navn: place.navn || 'Nyt sted',
    besog: [visit, ...earlier].sort((a, b) => b.dato.localeCompare(a.dato)),
  };
}

export async function loadPlace(ctx) {
  const id = ctx.draft.sted?.id;
  if (!id) return;
  try {
    ctx.place = (await get('sted', { id })).sted;
  } catch (error) {
    return;
  }
  if (ctx.alive) ctx.onPlace?.();
}

export function gradesStep(ctx) {
  const { draft } = ctx;
  const preview = h('div');
  const bmo = h('b.skive.lille');
  const kit = h('b');
  const paintPreview = () => preview.replaceChildren(placeCard(previewPlace(ctx)));
  const paintScore = () => {
    const base = ['bolle', 'smor', 'ost'].every(key => typeof draft.karakterer[key] === 'number');
    const all =
      base &&
      typeof draft.karakterer.kaffe === 'number' &&
      typeof draft.karakterer.sodt === 'number';
    bmo.textContent = base ? number(bmoScore(draft.karakterer), 1) : '–';
    kit.textContent = all ? number(kitScore(draft.karakterer), 1) : '–';
  };
  const where = h('p.hvor');
  const paintWhere = () => {
    const place = ctx.place ?? basePlace(draft);
    clear(where).append(
      h('img', { src: `/assets/art/bun-${place.bun ?? 1}.svg`, alt: '' }),
      h(
        'span.tekst',
        h('span.navn', place.navn ? `${place.navn}, ${place.by}` : 'Intet sted valgt'),
      ),
      h('a.link', { href: `#ny/${draft.id}/1` }, place.navn ? 'Skift' : 'Vælg'),
    );
  };
  const rows = GRADES.map(([key, label]) => {
    const row = bunRating({
      label,
      value: draft.karakterer[key],
      onChange: value => {
        draft.karakterer[key] = value;
        clearError(ctx, key);
        paintScore();
        paintPreview();
        changed(ctx);
      },
    });
    const message = h('p.besked', { id: `f-${key}-fejl`, role: 'alert', hidden: true });
    const slider = row.querySelector('[role="slider"]');
    slider.setAttribute('aria-describedby', message.id);
    ctx.fields.set(key, { control: slider, message });
    row.append(message);
    return row;
  });
  rows[0].append(h('p.tip', 'Tryk på en bolle. Tryk igen for en halv.'));
  ctx.onPlace = () => {
    paintWhere();
    paintPreview();
  };
  paintWhere();
  paintScore();
  paintPreview();
  loadPlace(ctx);
  setActionBar([
    h(
      'div.score',
      bmo,
      h('span.t', h('b', 'BMO-score'), 'ud af 6'),
      h('span.kit', kit, 'med kaffe og sødt'),
    ),
    nextButton(ctx),
  ]);
  return [
    h(
      'div.ny-to',
      h('div', where, ...rows),
      h('aside.live', h('h2', 'Sådan ser det ud på kortet'), preview),
    ),
  ];
}
