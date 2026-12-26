import { byId, make } from '../assets/js/core/elements.js';
import { joinWithAnd } from '../assets/js/core/text.js';
import { decimal, kr, share, shortDate } from './format.js';

const TRACK = 70;
const SHOWN = 6;

const strengthOf = rho => {
  if (Math.abs(rho) < 0.3) return 'kun svagt';
  return Math.abs(rho) < 0.5 ? 'moderat' : 'stærkt';
};

const writeCorrelation = ({ rank }) => {
  const { rho, lower, upper } = rank;
  const clear = lower > 0 || upper < 0;
  byId('korr').textContent =
    `Pris og BMO-score hænger ${clear ? strengthOf(rho) : 'ikke tydeligt'} sammen (Spearmans ρ er ${decimal(rho, 2)}, og med omtrent 95\u00a0% sikkerhed ligger den mellem ${decimal(lower, 2)} og ${decimal(upper, 2)}).`;
};

const sentence = text => (text.endsWith('.') ? text : `${text}.`);

const writeText = ({ bands, best }) => {
  const others = bands.filter(band => band !== best);
  const clearer = others.filter(band => band.versusBest.lower > 0);
  const unsure = others.filter(band => !(band.versusBest.lower > 0));
  const phrases = list => joinWithAnd(list.map(band => band.phrase));
  byId('vaerdi-h').textContent =
    `${clearer.length === others.length ? 'Størst chance for en god bolle til' : 'Flest gode boller til'} ${best.phrase}`;
  byId('vaerdi-forklar').textContent =
    `En god bolle har her en BMO-score på 5 eller mere. Bjælkerne viser, hvor mange af bollerne i hvert prisleje der var gode, og stregen viser, hvor andelen med 95\u00a0% sikkerhed ligger.${clearer.length ? ` Der er tydeligt flere gode til ${best.phrase} end ${sentence(phrases(clearer))}` : ''}${unsure.length ? ` Forskellen til ${phrases(unsure)} er for lille til at være sikker.` : ''}`;
};

const drawBands = ({ bands, best }) => {
  byId('vaerdi').replaceChildren(
    ...bands.map(band => {
      const row = make('div', `bj${band === best ? ' bedst' : ''}`);
      const track = make('div', 'spor');
      const fillBar = make('i', 'fyld');
      const whisker = make('i', 'knurhaar');
      const label = make('b', null, `${band.good} af ${band.n}`);
      const { lower, upper } = band.wilson;
      fillBar.style.setProperty('--bredde', `${(band.good / band.n) * TRACK}%`);
      whisker.style.left = `${lower * TRACK}%`;
      whisker.style.width = `${(upper - lower) * TRACK}%`;
      label.style.setProperty('--plads', `${upper * TRACK}%`);
      label.append(
        make(
          'span',
          'kun-laest',
          `, ${share(band.good / band.n)}, 95\u00a0%: ${share(lower)} til ${share(upper)}`,
        ),
      );
      track.append(fillBar, whisker, label);
      row.append(make('span', null, band.label), track);
      return row;
    }),
  );
};

const cheapestGood = scored => {
  const good = scored.filter(v => v.bmo >= 5).sort((a, b) => a.pris - b.pris || b.bmo - a.bmo);
  const last = good[SHOWN - 1];
  return last
    ? good.filter((v, i) => i < SHOWN || (v.pris === last.pris && v.bmo === last.bmo))
    : good;
};

const drawCheapestGood = ({ scored }) => {
  byId('femmere').replaceChildren(
    ...cheapestGood(scored).map((v, i) => {
      const item = make('li');
      const link = make('a');
      const image = make('img');
      const name = make('span');
      const place = make('small', null, `${v.by}, `);
      link.href = `../kort/#${v.slug}`;
      image.src = `../assets/bun-${(i % 6) + 1}.svg`;
      image.alt = '';
      image.width = 42;
      image.height = 30;
      place.append(make('time', null, shortDate(v.dato)));
      name.append(make('b', null, v.navn), place);
      link.append(image, name, make('em', null, decimal(v.bmo)), make('strong', null, kr(v.pris)));
      item.append(link);
      return item;
    }),
  );
};

export const renderBands = facts => {
  writeText(facts);
  drawBands(facts);
  writeCorrelation(facts);
  drawCheapestGood(facts);
};
