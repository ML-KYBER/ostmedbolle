import { date } from '../core/format.js';
import { bmoScore, kitScore } from '../review/score-rule.js';

const DAY = 86400;

function daysAgo(days) {
  const day = new Date();
  day.setDate(day.getDate() - days);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
}

export const GRADES = { bolle: 5, ost: 4.5, smor: 5, kaffe: 4, sodt: 5.5 };

function visit(day, grades, extra = {}) {
  return { dato: day, ...grades, bmo: bmoScore(grades), kit: kitScore(grades), ...extra };
}

export const NEW_PLACE = {
  navn: 'Café Smør',
  by: 'Vesterbro',
  bun: 4,
};

export const NEW_VISIT = visit(daysAgo(0), GRADES, {
  pris: 38,
  prisKit: 95,
  ostetype: 'Vesterhavsost',
});

export const PLACES = [
  { navn: 'Bageriet på Hjørnet', by: 'Nørrebro', bun: 2, score: 5.2, antal: 2 },
  { navn: 'Café Smør', by: 'Vesterbro', bun: 4, score: 4.6, antal: 1 },
  { navn: 'Den Lune Ovn', by: 'Indre by', bun: 3, score: 4.4, antal: 1 },
  { navn: 'Kringlehuset', by: 'Østerbro', bun: 1, score: 3.9, antal: 1, mangler: true },
  { navn: 'Morgenbageren', by: 'Frederiksberg', bun: 5, score: 3.1, antal: 1 },
  { navn: 'Rugbrødsbaren', by: 'Amager', bun: 6, score: 4.9, antal: 2, mangler: true },
  { navn: 'Søndagsbageren', by: 'Nordvest', bun: 2, score: 4.1, antal: 1 },
  { navn: 'Ovnen ved Søerne', by: 'Nørrebro', bun: 3, score: 3.6, antal: 1 },
  { navn: 'Bolle og Bønne', by: 'Vesterbro', bun: 5, score: 4.8, antal: 1 },
];

export const EDITED_PLACE = {
  navn: 'Bageriet på Hjørnet',
  by: 'Nørrebro',
  bun: 2,
  besog: [
    visit(
      daysAgo(18),
      { bolle: 5.5, ost: 5, smor: 5, kaffe: 4.5, sodt: 5 },
      { pris: 36, prisKit: 89, ostetype: 'Gammel knas' },
    ),
    visit(daysAgo(640), { bolle: 4.5, ost: 4, smor: 4.5, kaffe: 4, sodt: 4 }, { pris: 32 }),
  ],
};

const WEEKDAY = [[390, 1080]];
const SATURDAY = [[420, 960]];
export const HOURS = [WEEKDAY, WEEKDAY, WEEKDAY, WEEKDAY, [[390, 1140]], SATURDAY, [[480, 840]]];

export const TALLY = {
  anmeldelser: 128,
  steder: 121,
  snit: 4.4,
  seneste: { navn: 'Café Smør', tekst: 'I dag, 4,6' },
};

export function logLines(now = Math.floor(Date.now() / 1000)) {
  return [
    {
      tid: now - 120,
      art: 'udgiv',
      navn: 'Freja',
      tekst: { nr: 58, antal: 121 },
      kaede: 'a41f09c2be77d3e5',
    },
    { tid: now - 160, art: 'trin', navn: 'Freja', tekst: {}, kaede: '7c02e9d1f4a8b316' },
    {
      tid: now - 540,
      art: 'ret',
      navn: 'Freja',
      tekst: { tabel: 'besoeg', navn: 'Café Smør', ny: true },
      kaede: 'e93b5a07c1d24f88',
    },
    {
      tid: now - 3900,
      art: 'ret',
      navn: 'Oskar',
      tekst: { tabel: 'steder', navn: 'Kringlehuset' },
      kaede: '15d6c8ae02f97b40',
    },
    {
      tid: now - 7400,
      art: 'skjul',
      navn: 'Oskar',
      tekst: { tabel: 'steder', navn: 'Morgenbageren' },
      kaede: 'b8e4f17a930c62d5',
    },
    {
      tid: now - DAY - 600,
      art: 'backup',
      navn: null,
      tekst: { stoerrelse: 412000 },
      kaede: '3fa90d6be5c17284',
    },
    { tid: now - DAY - 4200, art: 'ind', navn: 'Oskar', tekst: {}, kaede: 'd2076c4e8b1af953' },
  ];
}

export const SIGNUPS = [
  { navn: 'Freja', email: 'freja@example.com', ago: 600 },
  { navn: null, email: 'bolle@example.com', ago: 3 * 3600 },
  { navn: 'Oskar', email: 'oskar@example.com', ago: DAY + 5000 },
  { navn: null, email: 'ost@example.com', ago: 3 * DAY },
  { navn: null, email: 'kaffe@example.com', ago: 6 * DAY },
];

export const TRASH = [
  { navn: 'Morgenbageren', sub: 'Sted, Frederiksberg', dage: 30 },
  { navn: `Den Lune Ovn, ${date(daysAgo(230))}`, sub: 'Anmeldelse', dage: 18 },
  { navn: 'Søndagsbageren', sub: 'Sted, Nordvest', dage: 3 },
];

export const CHECKS = [
  ['Forbindelse', 'TLS 1.3 med X25519MLKEM768', 'Forbindelsen bruger den nye nøgleudveksling'],
  ['Login', 'Kun passkeys med Face ID, ingen adgangskoder', '2 medlemmer, 3 passkeys'],
  [
    'Data på serveren',
    'XChaCha20-Poly1305 på hvert indholdsfelt',
    '20 stikprøver åbnede, nøgle version 1',
  ],
  [
    'Ende til ende',
    'WebAuthn PRF, AES-256-GCM, ML-KEM-1024 og X25519',
    'Holdnøglen er åbnet på denne enhed',
  ],
  [
    'Udgivelser',
    'Merkle-træ, Ed25519 og ML-DSA-87',
    'Udgivelse 58 med 121 steder, begge underskrifter passer',
  ],
  ['Logbog', 'Hashkæde med BLAKE2b', '1.204 linjer, kæden er hel'],
  ['Backup', 'ML-KEM-1024 og X25519, XChaCha20-Poly1305', 'Seneste backup i nat'],
  [
    'Statistik',
    'X25519, HKDF-SHA-256 og AES-256-GCM',
    'Afsluttede timer krypteres til holdets nøgle',
  ],
];

const WAVE = [3, 5, 4, 6, 8, 7, 5, 9, 12, 10, 8, 11, 14, 13, 9, 7, 10, 12, 15, 11];

export function minuteSeries() {
  return Array.from({ length: 60 }, (_, index) => WAVE[index % WAVE.length] + (index > 48 ? 6 : 0));
}

export function daySeries() {
  const base = [212, 188, 240, 265, 230, 310, 298, 205, 196, 251, 280, 244, 330, 345];
  return Array.from({ length: 30 }, (_, index) => base[index % base.length] + ((index * 37) % 60));
}

export const PUBLISH_DAYS = new Set([4, 11, 19, 26]);

export const SOURCES = [
  { label: 'Instagram', value: 2840 },
  { label: 'Google', value: 1610 },
  { label: 'Facebook', value: 720 },
  { label: 'TikTok', value: 390 },
  { label: 'Andre søgemaskiner', value: 160 },
];
