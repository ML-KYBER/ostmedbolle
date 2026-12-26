import { bmoScore, kitScore } from '../../site/assets/js/places/score-rule.js';
import { steder } from '../../site/kort/steder.js';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();

const visits = steder.flatMap(({ slug, besog }) => besog.map(visit => ({ slug, visit })));
check('Bolle med Ost has published scores to compare with', visits.length > 100, visits.length);
for (const { slug, visit } of visits) {
  const [bmo, kit] = [bmoScore(visit), kitScore(visit)];
  const isRight = bmo === visit.bmo && kit === visit.kit;
  check(`${slug} ${visit.dato} gets the published scores`, isRight, `${bmo} and ${kit}`);
}

const half = bmoScore({ bolle: 1, ost: 2, smor: 6 });
check('1.75 is rounded up', half === 1.8, half);

finish();
