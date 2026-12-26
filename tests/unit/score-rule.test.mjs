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

/** The same rule in whole numbers, with grades counted in halves: no rounding on the way. */
const onPaper = (bolle, ost, smor) => {
  const spread = Math.max(bolle, ost, smor) - Math.min(bolle, ost, smor);
  return Math.floor((5 * (6 * bolle + 4 * ost + 2 * smor - spread) + 6) / 12) / 10;
};

const HALVES = Array.from({ length: 15 }, (_, half) => half);
const sets = HALVES.flatMap(bolle => HALVES.flatMap(ost => HALVES.map(smor => [bolle, ost, smor])));
const off = sets.filter(set => {
  const [bolle, ost, smor] = set.map(half => half / 2);
  return bmoScore({ bolle, ost, smor }) !== onPaper(...set);
});
check('every set of grades gives the score it has on paper', off.length === 0, off.join(' '));

finish();
