import { ABROAD, REST_OF_DENMARK, regionOf, sectorOf } from '../assets/js/places/geography.js';
import { inOrder, mean, median, roundTo } from '../assets/js/core/numbers.js';

const REGION_FOR_SECTOR = { [REST_OF_DENMARK]: 'dk', [ABROAD]: 'verden' };
const LETTER_FOLDS = { Æ: 'AE', Ø: 'O', Å: 'A', É: 'E', È: 'E', Ê: 'E', Ü: 'U', Ö: 'O', Ä: 'A' };

const lettersOf = text =>
  [...text.toUpperCase()]
    .map(char => LETTER_FOLDS[char] ?? char)
    .join('')
    .replace(/[^A-Z]/g, '');

const symbolCandidates = name => {
  const words = name
    .split(/[^\p{L}]+/u)
    .map(lettersOf)
    .filter(Boolean);
  const letters = words.join('').padEnd(3, 'X');
  const initials = words.map(word => word[0]).join('');
  const consonants = letters[0] + letters.slice(1).replace(/[AEIOUY]/g, '');
  const candidates = [];
  if (words.length >= 3) candidates.push(initials.slice(0, 4));
  candidates.push(letters.slice(0, 3), letters.slice(0, 4), consonants.slice(0, 3));
  for (let i = 3; i < letters.length; i++) candidates.push(letters.slice(0, 2) + letters[i]);
  for (let i = 2; i < letters.length; i++) candidates.push(letters[0] + letters[1] + letters[i]);
  for (let i = 1; i < letters.length; i++)
    for (let j = i + 1; j < letters.length; j++)
      candidates.push(letters[0] + letters[i] + letters[j]);
  return candidates.filter(candidate => candidate.length >= 3);
};

const assignSymbols = places => {
  const taken = new Set();
  const symbols = new Map();
  for (const place of places) {
    const symbol =
      symbolCandidates(place.navn).find(candidate => !taken.has(candidate)) ??
      [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
        .flatMap(first => [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(second => first + second))
        .map(pair => lettersOf(place.navn).padEnd(1, 'X')[0] + pair)
        .find(candidate => !taken.has(candidate));
    taken.add(symbol);
    symbols.set(place.slug, symbol);
  }
  return symbols;
};

const toTicker = (place, symbol) => {
  // The list is newest first, so reversed the later of two visits on one day stays last.
  const visits = place.besog
    .filter(visit => visit.pris != null && visit.bmo != null)
    .reverse()
    .sort((a, b) => inOrder(a.dato, b.dato));
  if (!visits.length) return null;
  const latest = visits.at(-1);
  const previous = visits.at(-2);
  return {
    slug: place.slug,
    navn: place.navn,
    by: place.by,
    symbol,
    region: regionOf(place),
    sector: sectorOf(place),
    kurs: latest.bmo,
    pris: latest.pris,
    prisKit: latest.prisKit ?? null,
    valueRatio: latest.bmo ? roundTo(latest.pris / latest.bmo, 1) : null,
    change: previous ? roundTo(latest.bmo - previous.bmo, 1) : null,
    changePris: previous ? roundTo(latest.pris - previous.pris, 1) : null,
    visits: visits.length,
    latest: {
      dato: latest.dato,
      bmo: latest.bmo,
      pris: latest.pris,
      ostetype: latest.ostetype ?? null,
      link: latest.link ?? null,
    },
    series: visits.map(({ dato, pris, bmo }) => ({ dato, pris, bmo })),
  };
};

const buildSectors = tickers => {
  const groups = new Map();
  for (const ticker of tickers) {
    if (!groups.has(ticker.sector)) groups.set(ticker.sector, []);
    groups.get(ticker.sector).push(ticker);
  }
  return [...groups]
    .map(([by, members]) => {
      const changes = members.map(ticker => ticker.change).filter(change => change != null);
      return {
        by,
        region: REGION_FOR_SECTOR[by] ?? 'kbh',
        count: members.length,
        medianPris: median(members.map(ticker => ticker.pris)),
        meanKurs: roundTo(mean(members.map(ticker => ticker.kurs)), 2),
        change: changes.length ? roundTo(mean(changes), 2) : null,
      };
    })
    .sort((a, b) => b.count - a.count);
};

const halfYearOf = dato => `${dato.slice(0, 4)} H${Number(dato.slice(5, 7)) <= 6 ? 1 : 2}`;

const buildIndex = (visits, now) => {
  const periods = [];
  const last = `${now.getFullYear()} H${now.getMonth() < 6 ? 1 : 2}`;
  const byPeriod = new Map();
  for (const visit of visits) {
    const period = halfYearOf(visit.dato);
    if (!byPeriod.has(period)) byPeriod.set(period, []);
    byPeriod.get(period).push(visit);
  }
  const first = visits.reduce((min, visit) => (visit.dato < min ? visit.dato : min), '9999');
  let year = Number(first.slice(0, 4));
  let half = Number(first.slice(5, 7)) <= 6 ? 1 : 2;
  let carried = { medianPris: null, meanKurs: null };
  for (;;) {
    const period = `${year} H${half}`;
    const members = byPeriod.get(period) ?? [];
    if (members.length)
      carried = {
        medianPris: median(members.map(visit => visit.pris)),
        meanKurs: roundTo(mean(members.map(visit => visit.bmo)), 2),
      };
    periods.push({ period, ...carried, count: members.length });
    if (period >= last) break;
    if (half === 2) {
      year += 1;
      half = 1;
    } else half = 2;
  }
  return periods;
};

const largest = (tickers, sign) =>
  tickers
    .filter(ticker => ticker.change != null && Math.sign(ticker.change) === sign)
    .sort((a, b) => sign * (b.change - a.change))
    .slice(0, 5);

export function buildMarket(steder, now = new Date()) {
  const priced = steder.filter(place =>
    place.besog.some(visit => visit.pris != null && visit.bmo != null),
  );
  const symbols = assignSymbols(priced);
  const tickers = priced
    .map(place => toTicker(place, symbols.get(place.slug)))
    .filter(Boolean)
    .sort((a, b) => b.kurs - a.kurs || a.navn.localeCompare(b.navn, 'da'));
  const visits = tickers.flatMap(ticker => ticker.series);
  const dates = visits.map(visit => visit.dato).sort();
  return {
    tickers,
    sectors: buildSectors(tickers),
    index: buildIndex(visits, now),
    winners: largest(tickers, 1),
    losers: largest(tickers, -1),
    stats: {
      count: tickers.length,
      medianPris: median(tickers.map(ticker => ticker.pris)),
      meanKurs: roundTo(mean(tickers.map(ticker => ticker.kurs)), 2),
      first: dates[0],
      last: dates.at(-1),
    },
  };
}
