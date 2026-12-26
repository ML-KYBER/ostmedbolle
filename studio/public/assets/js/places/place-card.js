import { h, icon } from '../core/dom.js';
import { fullDate } from '../core/format.js';
import { GRADE_LABELS } from '../review/score-rule.js';

const scoreText = value => value.toFixed(1).replace('.', ',');
const gradeText = value => String(value).replace('.', ',');
const priceText = value => `${Math.round(value)} kr.`;

function dotTag(value, position) {
  if (value >= position) return 'i.f';
  return value > position - 1 ? 'i.h' : 'i';
}

function dots(value) {
  const count = Math.max(6, Math.ceil(value));
  return h(
    'span.prikker',
    Array.from({ length: count }, (_, index) => {
      const position = index + 1;
      return h(dotTag(value, position));
    }),
  );
}

function scoreRow(visit, size) {
  return h(
    'div.score',
    h(
      `b.skive.${size}`,
      visit.bmo === null || visit.bmo === undefined ? '?' : scoreText(visit.bmo),
    ),
    h('span.t', h('b', 'BMO-score'), 'ud af 6'),
    visit.kit === null || visit.kit === undefined
      ? null
      : h('span.kit', h('b', scoreText(visit.kit)), 'med kaffe og sødt'),
  );
}

function facts(visit) {
  const items = [];
  if (visit.pris !== null && visit.pris !== undefined) {
    items.push(h('li', `Bolle med ost: ${priceText(visit.pris)}`));
  }
  if (visit.prisKit !== null && visit.prisKit !== undefined) {
    items.push(h('li', `Med kaffe og sødt: ${priceText(visit.prisKit)}`));
  }
  if (visit.ostetype) items.push(h('li', `Osten: ${visit.ostetype}`));
  return items.length ? h('ul.fakta', items) : null;
}

function instagramLink(visit, text) {
  if (!visit.link) return null;
  return h(
    'a.btn.ost.lille',
    { href: visit.link, target: '_blank', rel: 'noopener noreferrer' },
    text,
    icon('pil', 's'),
  );
}

function grades(visit) {
  const rows = GRADE_LABELS.filter(([key]) => typeof visit[key] === 'number').map(([key, name]) =>
    h('div', h('dt', name), h('dd', dots(visit[key]), h('b', gradeText(visit[key])))),
  );
  return rows.length ? h('dl.karakterer', rows) : null;
}

function earlierVisit(visit) {
  const year = /^\d{4}/.exec(visit.dato ?? '')?.[0];
  return h(
    'section.besog.tidl',
    h('h4.tidl-titel', `Også besøgt ${fullDate(visit.dato)}`),
    scoreRow(visit, 'lille'),
    facts(visit),
    instagramLink(visit, year ? `Se anmeldelsen fra ${year}` : 'Se den anmeldelse'),
  );
}

export function placeCard(place) {
  const [latest, ...earlier] = place.besog;
  return h(
    'article.offentlig',
    h(
      'div.o-top',
      h('img', { src: `/assets/art/bun-${place.bun ?? 1}.svg`, alt: '' }),
      h(
        'div',
        place.lukket ? h('span.tag.moerk', 'Lukket') : null,
        h('h3.o-navn', place.navn),
        h(
          'p.sub',
          [place.by, latest ? `besøgt ${fullDate(latest.dato)}` : ''].filter(Boolean).join(', '),
        ),
      ),
    ),
    latest
      ? h(
          'section.besog',
          scoreRow(latest, 'stor'),
          grades(latest),
          facts(latest),
          instagramLink(latest, 'Se anmeldelsen på Instagram'),
        )
      : null,
    earlier.map(earlierVisit),
  );
}
