import { isDeepStrictEqual } from 'node:util';
import { emptyFolder } from '../../support/server.mjs';
import { check, driver } from './common.mjs';

const isCount = value => Number.isInteger(value) && value > 0;

const isLimit = limit =>
  limit === null ||
  (Array.isArray(limit) &&
    limit.length === 3 &&
    /^[a-z0-9-]+$/.test(limit[0]) &&
    limit.slice(1).every(isCount));

const KINDS = ['laas-op', 'ret', 'adgang', 'skift', 'udgiv', 'statistik'];

const isNeed = needs =>
  needs === null ||
  needs === 'session' ||
  (Array.isArray(needs) && needs.length > 0 && needs.every(kind => KINDS.includes(kind)));

const isAction = ({ navn, felter }) =>
  /^[a-z-]{2,24}$/.test(navn) &&
  isDeepStrictEqual(Object.keys(felter).sort(), ['limit', 'method', 'needs', 'run']) &&
  ['GET', 'POST'].includes(felter.method) &&
  isNeed(felter.needs) &&
  isLimit(felter.limit) &&
  felter.run === true;

const isCommand = ({ navn, felter }) =>
  /^[a-z][a-z-]*( [a-z][a-z-]*)?$/.test(navn) &&
  typeof felter.help === 'string' &&
  felter.run === true;

const twice = offers => {
  const names = offers.map(offer => offer.navn);
  return names.filter((name, index) => names.indexOf(name) !== index);
};

/** The server takes the lists as they are, so their shape is checked here. */
export function theActionsHaveTheRightShape() {
  const offered = driver(emptyFolder('studio-core-handlinger'), 'handlinger');
  for (const [what, fits] of [
    ['handlinger', isAction],
    ['kommandoer', isCommand],
  ]) {
    const offers = offered[what] ?? [];
    const wrong = offers.filter(offer => !fits(offer));
    check(`${what}: every one has the right shape`, offers.length > 10 && !wrong.length, wrong);
    check(`${what}: no name is used twice`, twice(offers).length === 0, twice(offers));
  }
}
