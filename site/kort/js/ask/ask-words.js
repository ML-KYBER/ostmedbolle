export const fold = text =>
  text
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o')
    .replace(/å/g, 'a')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/aa/g, 'a')
    .replace(/oe/g, 'o');

export const tokenise = text =>
  (text.toLowerCase().match(/\d+(?:[.,]\d+)?|\p{L}+/gu) ?? []).map(raw => ({
    raw,
    word: fold(raw),
  }));

const table = entries => Object.assign(Object.create(null), entries);

const NUMBER_WORDS = table({
  to: 2,
  tre: 3,
  fire: 4,
  fem: 5,
  seks: 6,
  syv: 7,
  otte: 8,
  ni: 9,
  ti: 10,
});

export const numberOf = word => {
  if (/^\d/.test(word)) return Number(word.replace(',', '.'));
  return NUMBER_WORDS[word] ?? null;
};

export const COMPARATORS = table({
  under: '<',
  over: '>',
  hojst: '<=',
  maks: '<=',
  max: '<=',
  maksimalt: '<=',
  mindst: '>=',
});

export const UNIT_WORDS = table({
  kr: 'pris',
  kroner: 'pris',
  point: 'bmo',
  score: 'bmo',
  bmo: 'bmo',
  pris: 'pris',
});

export const STOPWORDS = [
  'de',
  'den',
  'det',
  'der',
  'som',
  'er',
  'en',
  'et',
  'i',
  'pa',
  'af',
  'og',
  'eller',
  'med',
  'til',
  'fra',
  'for',
  'jeg',
  'vil',
  'gerne',
  'kan',
  'skal',
  'du',
  'mig',
  'dig',
  'find',
  'finde',
  'vis',
  'vise',
  'hvad',
  'hvor',
  'hvem',
  'hvilke',
  'hvilken',
  'ligger',
  'har',
  'at',
  'ost',
  'nu',
  'lige',
  'lidt',
  'noget',
  'ogsa',
  'bare',
  'sa',
  'ved',
  'om',
  'besog',
  'besogt',
  'gange',
  'score',
  'point',
  'bmo',
  'kr',
  'kroner',
  'pris',
  'alle',
  'mest',
  'min',
  'mit',
  'have',
  'idag',
  'dag',
  'by',
  'bydel',
  'kort',
  'bedomt',
  'bedomte',
  'anmeldt',
  'anmeldte',
];

export const SINGULAR_WORDS = ['bolle', 'bollen', 'sted', 'stedet', 'bageri', 'bageriet'];
export const PLURAL_WORDS = ['boller', 'bollerne', 'steder', 'stederne', 'bagerier', 'bagerierne'];

export const AREA_ALIASES = {
  nb: 'Nørrebro',
  frb: 'Frederiksberg',
  fberg: 'Frederiksberg',
  nv: 'Nordvest',
  city: 'Indre by',
  centrum: 'Indre by',
};

export const CHEESE_FAMILIES = [
  { label: 'Vesterhavsost', words: [['vesterhavsost']], match: 'vesterhavsost' },
  { label: 'Gammel knas', words: [['gammel', 'knas'], ['knas']], match: 'gammel knas' },
  { label: 'Danbo', words: [['danbo']], match: 'danbo' },
  { label: 'Comté', words: [['comte']], match: 'comte' },
  { label: 'Havarti', words: [['havarti']], match: 'havarti' },
  { label: 'Cheddar', words: [['cheddar']], match: 'cheddar' },
  { label: 'Gouda', words: [['gouda']], match: 'gouda' },
  { label: 'Emmenthaler', words: [['emmenthaler']], match: 'emmenthaler' },
  { label: 'Smørost', words: [['smorost']], match: 'smorost' },
  { label: 'Vegansk ost', words: [['vegansk', 'ost'], ['vegansk']], match: 'vegansk' },
  { label: 'Thise', words: [['thise']], match: 'thise' },
  { label: 'Arla Unika', words: [['arla', 'unika'], ['unika']], match: 'unika' },
  { label: 'Fyrtårnsost', words: [['fyrtarnsost']], match: 'fyrtarnsost' },
  { label: 'Ravost', words: [['ravost']], match: 'ravost' },
  { label: 'Høost', words: [['hoost']], match: 'hoost' },
  { label: 'Midsommer', words: [['midsommer']], match: 'midsommer' },
  { label: 'Rød krystal', words: [['rod', 'krystal'], ['krystal']], match: 'krystal' },
  { label: 'Klovborg', words: [['klovborg']], match: 'klovborg' },
  { label: 'Havgus', words: [['havgus']], match: 'havgus' },
  { label: 'Koryfé', words: [['koryfe']], match: 'koryfe' },
  { label: 'Henrykt', words: [['henrykt']], match: 'henrykt' },
  { label: 'Søbo', words: [['sobo']], match: 'sobo' },
  { label: 'Tangesøost', words: [['tangesoost']], match: 'tangesoost' },
];

export const editDistance = (a, b) => {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
};

export const fuzzyLimit = word => {
  if (word.length < 5) return 0;
  return word.length < 9 ? 1 : 2;
};
