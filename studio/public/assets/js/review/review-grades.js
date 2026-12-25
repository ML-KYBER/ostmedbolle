import { h, clear } from '../core/dom.js';
import { number } from '../core/format.js';
import { setActionBar } from '../core/shell.js';
import { bunRating } from './bun-rating.js';
import { placeCard } from '../places/place-card.js';
import { bmoScore, kitScore } from './score-rule.js';
import {
  basePlace,
  changed,
  clearError,
  loadPlace,
  nextButton,
  previewPlace,
} from './review-flow.js';

const GRADES = [
  ['bolle', 'Bollen'],
  ['ost', 'Osten'],
  ['smor', 'Smørret'],
  ['kaffe', 'Kaffen'],
  ['sodt', 'Det søde'],
];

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
        h('span.navn', place.navn || 'Intet sted valgt'),
        place.navn && place.by ? h('span.sub', place.by) : null,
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
