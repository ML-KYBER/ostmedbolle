const DISTRICTS = [
  'Nørrebro',
  'Østerbro',
  'Indre by',
  'Frederiksberg',
  'Amager',
  'Vesterbro',
  'Nordvest',
];
const COPENHAGEN_CENTRE = { lat: 55.676, lon: 12.568 };
const COPENHAGEN_RADIUS = 15000;
export const REST_OF_DENMARK = 'Resten af Danmark';
export const ABROAD = 'Udlandet';
const REGION_FOR_SECTOR = { [REST_OF_DENMARK]: 'dk', [ABROAD]: 'verden' };
const LETTER_FOLDS = { Æ: 'AE', Ø: 'O', Å: 'A', É: 'E', È: 'E', Ê: 'E', Ü: 'U', Ö: 'O', Ä: 'A' };

const distanceInMeters = (from, to) => {
  const radians = Math.PI / 180,
    haversine =
      Math.sin(((to.lat - from.lat) * radians) / 2) ** 2 +
      Math.cos(from.lat * radians) *
        Math.cos(to.lat * radians) *
        Math.sin(((to.lon - from.lon) * radians) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(haversine));
};

const regionOf = place => {
  if (DISTRICTS.includes(place.by)) return 'kbh';
  if (distanceInMeters(place, COPENHAGEN_CENTRE) < COPENHAGEN_RADIUS) return 'kbh';
  const inDenmark = place.lat > 54.5 && place.lat < 57.8 && place.lon > 8 && place.lon < 15.2;
  return inDenmark ? 'dk' : 'verden';
};

const round = (value, decimals) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

const median = values => {
  const sorted = [...values].sort((a, b) => a - b),
    n = sorted.length;
  return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
};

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
  const taken = new Set(),
    symbols = new Map();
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
  const series = place.besog
    .filter(visit => visit.pris != null && visit.bmo != null)
    .map(({ dato, pris, bmo }) => ({ dato, pris, bmo }))
    .sort((a, b) => (a.dato < b.dato ? -1 : a.dato > b.dato ? 1 : 0));
  if (!series.length) return null;
  const latest = series.at(-1),
    previous = series.at(-2),
    full = place.besog.find(visit => visit.dato === latest.dato);
  return {
    slug: place.slug,
    navn: place.navn,
    by: place.by,
    symbol,
    region: regionOf(place),
    kurs: latest.bmo,
    pris: latest.pris,
    prisKit: full.prisKit ?? null,
    valueRatio: round(latest.pris / latest.bmo, 1),
    change: previous ? round(latest.bmo - previous.bmo, 1) : null,
    changePris: previous ? round(latest.pris - previous.pris, 1) : null,
    visits: series.length,
    latest: {
      dato: latest.dato,
      bmo: latest.bmo,
      pris: latest.pris,
      ostetype: full.ostetype ?? null,
      link: full.link ?? null,
    },
    series,
  };
};

export const sectorOf = ticker =>
  ticker.region === 'kbh' ? ticker.by : ticker.region === 'dk' ? REST_OF_DENMARK : ABROAD;

const buildSectors = tickers => {
  const groups = new Map();
  for (const ticker of tickers) {
    const key = sectorOf(ticker);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(ticker);
  }
  return [...groups]
    .map(([by, members]) => {
      const changes = members.map(ticker => ticker.change).filter(change => change != null);
      return {
        by,
        region: REGION_FOR_SECTOR[by] ?? 'kbh',
        count: members.length,
        medianPris: median(members.map(ticker => ticker.pris)),
        meanKurs: round(mean(members.map(ticker => ticker.kurs)), 2),
        change: changes.length ? round(mean(changes), 2) : null,
      };
    })
    .sort((a, b) => b.count - a.count);
};

const halfYearOf = dato => `${dato.slice(0, 4)} H${Number(dato.slice(5, 7)) <= 6 ? 1 : 2}`;

const buildIndex = (visits, now) => {
  const periods = [],
    last = `${now.getFullYear()} H${now.getMonth() < 6 ? 1 : 2}`,
    byPeriod = new Map();
  for (const visit of visits) {
    const period = halfYearOf(visit.dato);
    if (!byPeriod.has(period)) byPeriod.set(period, []);
    byPeriod.get(period).push(visit);
  }
  const first = visits.reduce((min, visit) => (visit.dato < min ? visit.dato : min), '9999');
  let year = Number(first.slice(0, 4)),
    half = Number(first.slice(5, 7)) <= 6 ? 1 : 2,
    carried = { medianPris: null, meanKurs: null };
  for (;;) {
    const period = `${year} H${half}`,
      members = byPeriod.get(period) ?? [];
    if (members.length)
      carried = {
        medianPris: median(members.map(visit => visit.pris)),
        meanKurs: round(mean(members.map(visit => visit.bmo)), 2),
      };
    periods.push({ period, ...carried, count: members.length });
    if (period >= last) break;
    if (half === 2) ((year += 1), (half = 1));
    else half = 2;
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
      meanKurs: round(mean(tickers.map(ticker => ticker.kurs)), 2),
      first: dates[0],
      last: dates.at(-1),
    },
  };
}
