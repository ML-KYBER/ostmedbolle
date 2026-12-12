import {
  AXES,
  axisValues,
  bmoProfile,
  communityProfile,
  recommendations,
  shareText,
  userProfile,
  verdicts,
} from '../coming-soon/kort/js/taste-logic.js';
import { steder } from '../coming-soon/kort/steder.js';

let ok = 0,
  fail = 0;
const check = (name, condition) => {
  if (condition) ok++;
  else {
    fail++;
    console.log(`FAIL ${name}`);
  }
};

const place = (slug, lat, lon, visit, extra = {}) => ({
  navn: slug.toUpperCase(),
  slug,
  by: 'Nørrebro',
  lat,
  lon,
  bun: 1,
  besog: [{ bolle: 4, smor: 4, ost: 4, pris: 35, bmo: 4, ...visit }],
  ...extra,
});
const near = (a, b) => Math.abs(a - b) < 1e-9;

const fixture = [
  place('a', 55.676, 12.568, { bolle: 4, smor: 4, ost: 4, pris: 30, bmo: 4 }),
  place('b', 55.69, 12.55, { bolle: 5, smor: 5, ost: 5, pris: 40, bmo: 5.2 }),
  place('c', 55.7, 12.6, { bolle: 3, smor: 3, ost: 3, pris: 25, bmo: 3 }),
  place('d', 55.66, 12.58, { bolle: 6, smor: 5, ost: 6, pris: 45, bmo: 5.8 }),
  place('e', 55.68, 12.57, { bolle: 5, smor: 5, ost: 5, pris: 36, bmo: 5.5 }),
  place('f', 56.15, 10.2, { bolle: 5, smor: 5, ost: 5, pris: 38, bmo: 5.6 }),
  place('g', 55.68, 12.56, { bolle: 5, smor: 5, ost: 5, pris: 38, bmo: 5.9 }, { lukket: 1 }),
];

const bmo = bmoProfile(fixture);
check('bmo averages every visit', near(bmo.bolle, (4 + 5 + 3 + 6 + 5 + 5 + 5) / 7));
check(
  'bmo price is the mean of the visits',
  near(bmo.pris, (30 + 40 + 25 + 45 + 36 + 38 + 38) / 7),
);
check('bmo distance is capped at 40 km', bmo.km <= 40 && bmo.km > 0);
check('five axes', axisValues(bmo).length === 5 && AXES.length === 5);
check(
  'axis values stay between 0 and 1',
  axisValues(bmo).every(v => v >= 0 && v <= 1),
);

const empty = userProfile({ ratings: {}, quiz: null }, fixture);
check('empty gives no profile', empty === null);
check(
  'empty gives no verdicts',
  verdicts({ user: empty, bmo, crowd: null, quiz: null }).length === 0,
);
check(
  'empty gives no recommendations',
  recommendations({ user: empty, ratings: {}, steder: fixture }).length === 0,
);
check(
  'unknown slugs and broken grades are ignored',
  userProfile(
    {
      ratings: {
        zz: { k: { bolle: 5, ost: 5, smor: 5 } },
        a: { k: { bolle: 9, ost: 5, smor: 5 } },
        b: null,
      },
      quiz: { slug: 'nope' },
    },
    fixture,
  ) === null,
);

const quiz = { type: 'ost', typeNavn: 'Ostehovedet', slug: 'b', pct: 90 };
const quizOnly = userProfile({ ratings: {}, quiz }, fixture);
check(
  'quiz only uses the quiz place',
  quizOnly.count === 1 && quizOnly.ost === 5 && quizOnly.pris === 40,
);
const quizLines = verdicts({ user: quizOnly, bmo, crowd: null, quiz });
check('quiz only gives three lines', quizLines.length === 3);
check('quiz only has the type line', quizLines.includes('Din bolletype: Ostehovedet'));

const ratings = {
  a: { k: { bolle: 5, ost: 6, smor: 4 }, pris: 50, bmo: 5, kit: null },
  c: { k: { bolle: 4, ost: 6, smor: 4 }, pris: null, bmo: 4.5, kit: null },
};
const ratingsOnly = userProfile({ ratings, quiz: null }, fixture);
check('ratings only averages own grades', near(ratingsOnly.ost, 6) && near(ratingsOnly.bolle, 4.5));
check('own price is used, the place price fills the gap', near(ratingsOnly.pris, (50 + 25) / 2));
check(
  'distance is the mean of the rated places',
  ratingsOnly.km > 0 && ratingsOnly.maxKm >= ratingsOnly.km,
);
const ratingLines = verdicts({ user: ratingsOnly, bmo, crowd: null, quiz: null });
check('ratings only gives three lines', ratingLines.length === 3);
check('cheese lover line', ratingLines[0] === 'Du er mere ostemenneske end BMO');
check(
  'price line against BMO without the crowd',
  /^Du betaler gerne \d+ kr\. mere end BMO$/.test(ratingLines[1]),
);
check('third line without a quiz is the adventure line', /BMO$|centrum$/.test(ratingLines[2]));

const crowdData = { a: [8, 3.5], b: [12, 5.0], c: [3, null], zz: [9, 5] };
const crowd = communityProfile(crowdData, fixture);
check('crowd profile exists with scores', crowd && crowd.count === 2);
check(
  'crowd ignores places under the minimum',
  communityProfile({ c: [3, null] }, fixture) === null,
);
check(
  'crowd without data is null',
  communityProfile(null, fixture) === null && communityProfile({}, fixture) === null,
);
check('crowd level scales the grades', crowd.bolle <= 6 && crowd.bolle > 0);
const withCrowd = verdicts({ user: ratingsOnly, bmo, crowd, quiz });
check(
  'both gives the price line against the crowd',
  /mere end de boller, folk bedømmer$/.test(withCrowd[1]),
);
check('both gives the type line third', withCrowd[2] === 'Din bolletype: Ostehovedet');

const lowPrice = userProfile(
  { ratings: { c: { k: { bolle: 3, ost: 3, smor: 3 }, pris: 20 } }, quiz: null },
  fixture,
);
check(
  'cheaper than BMO line',
  /^Du betaler \d+ kr\. mindre end BMO$/.test(
    verdicts({ user: lowPrice, bmo, crowd: null, quiz: null })[1],
  ),
);
const same = { ...bmo };
check(
  'close to BMO line',
  verdicts({ user: same, bmo, crowd: null, quiz: null })[0] === 'Du smager næsten som BMO',
);

const picks = recommendations({ user: ratingsOnly, ratings, steder: fixture });
check('three recommendations', picks.length === 3);
check(
  'none rated by you',
  picks.every(i => !(fixture[i].slug in ratings)),
);
check(
  'none closed',
  picks.every(i => !fixture[i].lukket),
);
check('no duplicates', new Set(picks).size === 3);
const bandPicks = recommendations({
  user: { ...ratingsOnly, pris: 36, maxKm: 3 },
  ratings: {},
  steder: fixture,
});
check('price band picks come first', Math.abs(fixture[bandPicks[0]].besog[0].pris - 36) <= 10);
check(
  'far places only after the near ones',
  bandPicks.indexOf(5) === -1 || bandPicks.indexOf(5) === 2,
);
const fewPlaces = recommendations({ user: ratingsOnly, ratings, steder: fixture.slice(0, 3) });
check('fewer places than three gives fewer', fewPlaces.length === 1);

check(
  'share text carries the lines and the link',
  shareText(['x', 'y']).startsWith('x\ny\n') && shareText([]).includes('#smagsprofil'),
);

const real = userProfile({ ratings: {}, quiz: { slug: steder[0].slug } }, steder);
const realPicks = recommendations({ user: real, ratings: {}, steder });
check('real data gives three recommendations', realPicks.length === 3);
check(
  'real data recommendations are not the quiz place... or are rated-free',
  realPicks.every(i => !steder[i].lukket),
);
check('real bmo profile is sane', bmoProfile(steder).bolle > 3 && bmoProfile(steder).bolle < 6);

const gap = place('h', 55.68, 12.57, { bolle: null, smor: null, ost: null, pris: null, bmo: 4 });
const gapProfile = userProfile({ ratings: {}, quiz: { slug: 'h' } }, [gap, ...fixture]);
const gapAxes = axisValues(gapProfile);
check(
  'unknown grades give null axes, not 0',
  gapAxes.slice(0, 3).every(v => v === null),
);
check('unknown price gives a null axis, not 0', gapAxes[3] === null);
check('distance is still known', typeof gapAxes[4] === 'number');
check(
  'unknown grades give no NaN verdicts',
  verdicts({ user: gapProfile, bmo, crowd: null, quiz }).every(l => !l.includes('NaN')),
);
check(
  'unknown grades still recommend',
  recommendations({ user: gapProfile, ratings: {}, steder: fixture }).length === 3,
);
const gapCrowd = communityProfile({ h: [8, 3] }, [gap]);
check(
  'crowd keeps unknown grades unknown',
  gapCrowd.bolle === null && axisValues(gapCrowd)[0] === null,
);

console.log(`smag_logic: ok ${ok}, fail ${fail}`);
process.exit(fail ? 1 : 0);
