import {
  BUTTERS,
  CHEESES,
  CUTS,
  DEFAULTS,
  DOUGHS,
  RANGES,
  TOPPINGS,
  clamp,
  pick,
} from './bake-options.js';

export const MIN_SCORE = 1;
export const MAX_SCORE = 6;

const DOUGH_RULES = {
  hvede: { base: 3, browning: 1, proof: [2, 4], golden: 0.1 },
  fuldkorn: { base: 3.3, browning: 0.9, proof: [3, 5], golden: 0.1 },
  surdej: { base: 3.8, browning: 1, proof: [6, 9], golden: 0.4 },
  brioche: { base: 3.5, browning: 1.3, proof: [3, 5], golden: 0.1 },
};

const BROWNING_BANDS = [
  { max: 0.55, id: 'raa', bolle: -1.4, rest: 0 },
  { max: 0.8, id: 'bleg', bolle: -0.4, rest: 0 },
  { max: 1.35, id: 'gylden', bolle: 1, rest: 0 },
  { max: 1.7, id: 'moerk', bolle: 0.1, rest: 0 },
  { max: 2.2, id: 'svedet', bolle: -1.2, rest: -0.4 },
  { max: Infinity, id: 'braendt', bolle: -2.2, rest: -1 },
];

const PROOF_POINTS = { inside: 0.6, perHourOutside: 0.5, worst: -1.2 };
const CUT_BOLLE = { hel: -0.2, halv: 0, ristet: 0.3 };

const BUTTER_RULES = {
  nej: { base: 1.5, warm: 0, cold: 0 },
  tyndt: { base: 3.6, warm: 0.4, cold: 0 },
  tykt: { base: 4.2, warm: 0.5, cold: 0 },
  smeltet: { base: 3.8, warm: 1.6, cold: -0.6 },
};
const BUTTER_ON_WHOLE = -1;
const THICK_BUTTER_AND_CHEESE = { butter: 'tykt', minMm: 6, points: -0.4 };

const CHEESE_RULES = {
  mild: { base: 2.7, ideal: [3, 5], inside: 0.8 },
  lagret: { base: 3.8, ideal: [5, 7], inside: 1 },
  ekstra: { base: 4.1, ideal: [4, 6], inside: 0.8 },
  gammel: { base: 3.6, ideal: [2, 4], inside: 0.8 },
  vegansk: { base: 2.1, ideal: [3, 5], inside: 0.6 },
};
const THICK_AGED = { ids: ['lagret', 'ekstra'], minMm: 5, points: 0.5 };
const CHEESE_PER_MM_OUTSIDE = 0.4;
const CHEESE_WORST = -1;
const CHEESE_ON_WHOLE = -0.8;
const CHEESE_TOASTED = { default: 0.4, vegansk: -0.2 };

const TOPPING_ON_CHEESE = {
  ingen: {},
  peber: { mild: 0.1, lagret: 0.3, ekstra: 0, gammel: 0.2, vegansk: 0.2 },
  salt: { mild: 0.1, lagret: -0.3, ekstra: -0.3, gammel: -0.3, vegansk: 0.3 },
  honning: { mild: -0.2, lagret: 0.3, ekstra: 0.6, gammel: 1, vegansk: 0.2 },
  syltetoej: { mild: 0.4, lagret: 0.2, ekstra: 0, gammel: -0.2, vegansk: 0.3 },
};

const VERDICTS = [
  { min: 5, text: 'En bolle i topklassen. Den kunne stå på kortet.' },
  { min: 4, text: 'Rigtig god bolle. Lidt endnu, så er den helt i toppen.' },
  { min: 3, text: 'Fin bolle. Der er mere i den.' },
  { min: 2, text: 'Spiselig, men ikke mere. Prøv en anden ost eller en længere hævning.' },
  { min: 0, text: 'Her er der plads til at gøre det bedre. Bag igen.' },
];
const SPECIAL_VERDICTS = {
  braendt: 'Det lugter af brændt. Skru ned for ovnen næste gang.',
  raa: 'Dejen er ikke bagt færdig. Giv den længere i ovnen.',
  svedet: 'Skorpen er svedet. Lidt mindre varme eller tid, og den er god.',
  honningGammel: 'Honning på gammel ost er en vinder.',
  hel: 'En hel bolle er svær at smøre og lægge ost på. Skær den over.',
};

export const round1 = value => Math.round(value * 10) / 10;
const limit = value => round1(clamp(value, MIN_SCORE, MAX_SCORE));

export const normalize = choices => ({
  dough: clamp(Math.round(choices.dough ?? DEFAULTS.dough), 0, DOUGHS.length - 1),
  proof: clamp(Math.round(choices.proof ?? DEFAULTS.proof), RANGES.proof.min, RANGES.proof.max),
  temp: clamp(Math.round(choices.temp ?? DEFAULTS.temp), RANGES.temp.min, RANGES.temp.max),
  minutes: clamp(
    Math.round(choices.minutes ?? DEFAULTS.minutes),
    RANGES.minutes.min,
    RANGES.minutes.max,
  ),
  cut: clamp(Math.round(choices.cut ?? DEFAULTS.cut), 0, CUTS.length - 1),
  butter: clamp(Math.round(choices.butter ?? DEFAULTS.butter), 0, BUTTERS.length - 1),
  cheese: clamp(Math.round(choices.cheese ?? DEFAULTS.cheese), 0, CHEESES.length - 1),
  thickness: clamp(
    Math.round(choices.thickness ?? DEFAULTS.thickness),
    RANGES.thickness.min,
    RANGES.thickness.max,
  ),
  topping: clamp(Math.round(choices.topping ?? DEFAULTS.topping), 0, TOPPINGS.length - 1),
});

export const browning = choices => {
  const { dough, temp, minutes } = normalize(choices);
  const rate = DOUGH_RULES[pick(DOUGHS, dough).id].browning;
  return Math.max(0, ((temp - 120) * minutes * rate) / 1200);
};

export const browningBand = amount => BROWNING_BANDS.find(band => amount < band.max);

export const proofWindow = doughIndex => DOUGH_RULES[pick(DOUGHS, doughIndex).id].proof;

const distanceOutside = (value, [low, high]) =>
  value < low ? low - value : value > high ? value - high : 0;

const bolleScore = (c, band) => {
  const rules = DOUGH_RULES[pick(DOUGHS, c.dough).id];
  const outside = distanceOutside(c.proof, rules.proof);
  const proofPoints =
    outside === 0
      ? PROOF_POINTS.inside
      : Math.max(PROOF_POINTS.worst, PROOF_POINTS.inside - PROOF_POINTS.perHourOutside * outside);
  const goldenBonus = band.id === 'gylden' ? rules.golden : 0;
  const cutPoints = band.rest < 0 ? 0 : CUT_BOLLE[CUTS[c.cut].id];
  return rules.base + proofPoints + band.bolle + goldenBonus + cutPoints;
};

const butterScore = (c, band) => {
  const butter = BUTTERS[c.butter].id;
  const rules = BUTTER_RULES[butter];
  let points = rules.base + (c.cut === 2 ? rules.warm : rules.cold);
  if (c.cut === 0 && butter !== 'nej') points += BUTTER_ON_WHOLE;
  if (butter === THICK_BUTTER_AND_CHEESE.butter && c.thickness >= THICK_BUTTER_AND_CHEESE.minMm) {
    points += THICK_BUTTER_AND_CHEESE.points;
  }
  return points + band.rest;
};

const cheeseScore = (c, band) => {
  const id = CHEESES[c.cheese].id;
  const rules = CHEESE_RULES[id];
  const outside = distanceOutside(c.thickness, rules.ideal);
  const thicknessPoints =
    outside === 0
      ? rules.inside
      : Math.max(CHEESE_WORST, rules.inside - CHEESE_PER_MM_OUTSIDE * outside - 0.3);
  const thickAged =
    THICK_AGED.ids.includes(id) && c.thickness >= THICK_AGED.minMm ? THICK_AGED.points : 0;
  const toasted = c.cut === 2 ? (CHEESE_TOASTED[id] ?? CHEESE_TOASTED.default) : 0;
  const whole = c.cut === 0 ? CHEESE_ON_WHOLE : 0;
  const topping = TOPPING_ON_CHEESE[TOPPINGS[c.topping].id][id] ?? 0;
  return rules.base + thicknessPoints + thickAged + toasted + whole + topping + band.rest;
};

export const score = choices => {
  const c = normalize(choices);
  const amount = browning(c);
  const band = browningBand(amount);
  const bolle = limit(bolleScore(c, band));
  const smor = limit(butterScore(c, band));
  const ost = limit(cheeseScore(c, band));
  const spread = Math.max(bolle, smor, ost) - Math.min(bolle, smor, ost);
  const total = limit((ost * 2 + bolle * 3 + smor) / 6 - spread / 12);
  return { bolle, smor, ost, total, browning: amount, band: band.id };
};

export const verdict = choices => {
  const c = normalize(choices);
  const result = score(c);
  if (SPECIAL_VERDICTS[result.band]) return SPECIAL_VERDICTS[result.band];
  if (c.cut === 0) return SPECIAL_VERDICTS.hel;
  if (c.topping === 3 && c.cheese === 3) return SPECIAL_VERDICTS.honningGammel;
  return VERDICTS.find(entry => result.total >= entry.min).text;
};
