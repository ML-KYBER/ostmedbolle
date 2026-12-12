export const MAX_GUESSES = 6;
export const SHARE_URL = 'https://ostmedbolle.dk/kort/#gaet-bollen';
export const STATES = { right: 'ret', close: 'taet', wrong: 'forkert' };

const FIRST_DAY = Date.UTC(2026, 11, 1);
const DAY_MS = 86400000;
const SHUFFLE_SEED = 20261201;
const COPENHAGEN_CENTRE = { lat: 55.676, lon: 12.568 };
const COPENHAGEN_RADIUS = 15000;
const DISTRICTS = [
  'Nørrebro',
  'Østerbro',
  'Indre by',
  'Frederiksberg',
  'Amager',
  'Vesterbro',
  'Nordvest',
];
const CLOSE_PRICE = 5;
const CLOSE_SCORE = 0.5;
const CLOSE_METERS = 1000;
const NO_BREAK_SPACE = ' ';
const SQUARES = { ret: '🟧', taet: '🟨', forkert: '⬜' };
const COPENHAGEN_DATE = new Intl.DateTimeFormat('da-DK', {
  timeZone: 'Europe/Copenhagen',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const COPENHAGEN_STAMP = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Copenhagen',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  hourCycle: 'h23',
});

export const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
export const DIRECTION_NAMES = [
  'nord',
  'nordøst',
  'øst',
  'sydøst',
  'syd',
  'sydvest',
  'vest',
  'nordvest',
];
export const CLUE_LABELS = {
  distance: 'Afstand',
  price: 'Pris',
  score: 'Score',
  cheese: 'Ost',
  year: 'Besøgt',
};
const WORDS = {
  here: 'her',
  same: 'samme',
  sameYear: 'samme år',
  dearer: 'dyrere',
  cheaper: 'billigere',
  higher: 'højere',
  lower: 'lavere',
  earlier: 'tidligere',
  later: 'senere',
  otherCheese: 'en anden',
  unknownCheese: 'ukendt',
};

const latest = place => place.besog[0];

export const dayNumber = (date = new Date()) => {
  const parts = Object.fromEntries(
    COPENHAGEN_DATE.formatToParts(date).map(part => [part.type, +part.value]),
  );
  return Math.round((Date.UTC(parts.year, parts.month - 1, parts.day) - FIRST_DAY) / DAY_MS) + 1;
};

const hashOf = text => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x2c1b3c6d);
  hash ^= hash >>> 12;
  hash = Math.imul(hash, 0x297a2d39);
  return (hash ^ (hash >>> 15)) >>> 0;
};

const inCopenhagen = place =>
  DISTRICTS.includes(place.by) || haversine(place, COPENHAGEN_CENTRE) < COPENHAGEN_RADIUS;

export const candidatesOf = places =>
  places
    .filter(place => latest(place).bmo != null && latest(place).pris != null && inCopenhagen(place))
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));

export const answerFor = (day, places) => {
  let best = null,
    bestHash = Infinity;
  for (const place of candidatesOf(places)) {
    const hash = hashOf(`${SHUFFLE_SEED}:${day}:${place.slug}`);
    if (hash < bestHash) {
      best = place;
      bestHash = hash;
    }
  }
  return best;
};

export const bearingIndex = (from, to) => {
  const north = to.lat - from.lat,
    east = (to.lon - from.lon) * Math.cos((((from.lat + to.lat) / 2) * Math.PI) / 180);
  return (Math.round(Math.atan2(east, north) / (Math.PI / 4)) + 8) % 8;
};

const haversine = (from, to) => {
  const radians = Math.PI / 180,
    a =
      Math.sin(((to.lat - from.lat) * radians) / 2) ** 2 +
      Math.cos(from.lat * radians) *
        Math.cos(to.lat * radians) *
        Math.sin(((to.lon - from.lon) * radians) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(a));
};

export const formatMeters = meters => {
  if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)}${NO_BREAK_SPACE}m`;
  if (meters < 100000) return `${(meters / 1000).toFixed(1).replace('.', ',')}${NO_BREAK_SPACE}km`;
  return `${Math.round(meters / 1000)}${NO_BREAK_SPACE}km`;
};

const cheeseOf = place => latest(place).ostetype?.trim() || WORDS.unknownCheese;

const compareNumber = (guessValue, answerValue, closeLimit, [more, less, same]) => {
  const difference = answerValue - guessValue;
  if (Math.abs(difference) < 0.05) return { state: STATES.right, word: same };
  return {
    state: Math.abs(difference) <= closeLimit ? STATES.close : STATES.wrong,
    word: difference > 0 ? more : less,
  };
};

export const compareGuess = (guess, answer) => {
  const guessVisit = latest(guess),
    answerVisit = latest(answer),
    sameSpot = guess.slug === answer.slug,
    meters = haversine(guess, answer),
    direction = bearingIndex(guess, answer);
  const distance = sameSpot
    ? { state: STATES.right, value: `0${NO_BREAK_SPACE}m`, word: WORDS.here, arrow: '' }
    : {
        state: meters < CLOSE_METERS ? STATES.close : STATES.wrong,
        value: formatMeters(meters),
        word: DIRECTION_NAMES[direction],
        arrow: ARROWS[direction],
      };
  const guessYear = +guessVisit.dato.slice(0, 4),
    answerYear = +answerVisit.dato.slice(0, 4);
  const cheeseMatch =
    cheeseOf(guess).toLocaleLowerCase('da') === cheeseOf(answer).toLocaleLowerCase('da');
  return {
    distance: { ...distance, meters },
    price: {
      ...compareNumber(guessVisit.pris, answerVisit.pris, CLOSE_PRICE, [
        WORDS.dearer,
        WORDS.cheaper,
        WORDS.same,
      ]),
      value: `${Math.round(guessVisit.pris)} kr.`,
    },
    score: {
      ...compareNumber(guessVisit.bmo, answerVisit.bmo, CLOSE_SCORE, [
        WORDS.higher,
        WORDS.lower,
        WORDS.same,
      ]),
      value: guessVisit.bmo.toFixed(1).replace('.', ','),
    },
    cheese: {
      state: cheeseMatch ? STATES.right : STATES.wrong,
      value: cheeseOf(guess),
      word: cheeseMatch ? WORDS.same : WORDS.otherCheese,
    },
    year: {
      ...compareNumber(guessYear, answerYear, 1, [WORDS.later, WORDS.earlier, WORDS.sameYear]),
      value: String(guessYear),
    },
  };
};

export const CLUE_KEYS = ['distance', 'price', 'score', 'cheese', 'year'];

export const shareText = (day, comparisons, won) => {
  const rows = comparisons.map(comparison =>
    CLUE_KEYS.map(key => SQUARES[comparison[key].state]).join(''),
  );
  return [
    `Gæt bollen #${day} ${won ? comparisons.length : 'X'}/${MAX_GUESSES}`,
    ...rows,
    SHARE_URL,
  ].join('\n');
};

const wallClock = date => {
  const parts = Object.fromEntries(
    COPENHAGEN_STAMP.formatToParts(date).map(part => [part.type, +part.value]),
  );
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
};

export const secondsToMidnight = (now = new Date()) => {
  const wall = wallClock(now),
    nextMidnight = Math.floor(wall / DAY_MS) * DAY_MS + DAY_MS;
  let target = now.getTime() + (nextMidnight - wall);
  target += nextMidnight - wallClock(new Date(target));
  return Math.max(0, Math.round((target - now.getTime()) / 1000));
};

export const formatCountdown = seconds => {
  const minutes = Math.max(1, Math.ceil(seconds / 60)),
    hours = Math.floor(minutes / 60),
    rest = minutes % 60,
    parts = [];
  if (hours) parts.push(`${hours} t`);
  if (rest || !hours) parts.push(`${rest} min`);
  return `Næste bolle om ${parts.join(' ')}`;
};

export const freshGame = previous => ({
  day: 0,
  guesses: [],
  done: false,
  won: false,
  played: previous?.played || 0,
  wins: previous?.wins || 0,
  streak: previous?.streak || 0,
  best: previous?.best || 0,
  lastWin: previous?.lastWin || 0,
});

export const restoreGame = (stored, day, knownSlugs) => {
  const base = freshGame(stored && typeof stored === 'object' ? stored : null);
  base.day = day;
  if (!stored || stored.day !== day || !Array.isArray(stored.guesses)) return base;
  const guesses = stored.guesses.filter(
    (slug, i, all) => knownSlugs.has(slug) && all.indexOf(slug) === i,
  );
  return { ...base, guesses, done: Boolean(stored.done), won: Boolean(stored.won) };
};

export const finishGame = (game, won) => {
  const continued = game.lastWin === game.day - 1;
  game.done = true;
  game.won = won;
  game.played++;
  if (won) {
    game.wins++;
    game.streak = (continued ? game.streak : 0) + 1;
    game.best = Math.max(game.best, game.streak);
    game.lastWin = game.day;
  } else game.streak = 0;
  return game;
};

export const activeStreak = (game, day) => (game.lastWin >= day - 1 ? game.streak : 0);

export const statsLine = (game, day) =>
  `Spillet ${game.played}, vundet ${game.wins}, stime ${activeStreak(game, day)}`;
