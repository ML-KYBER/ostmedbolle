import { oneDecimal } from '../../../assets/js/core/text.js';
import { distanceInMeters } from '../../../assets/js/places/geography.js';
import { formatLongDistance, formatPrice, normalizeSearchText } from '../core/words.js';

export const QUESTIONS = [
  {
    key: 'bolle',
    prompt: 'Hvad skal bollen kunne?',
    answers: [
      ['perfekt', 'Være perfekt. Den er fundamentet'],
      ['holde', 'Holde sammen på osten'],
      ['ligeglad', 'Ingenting, den er bare transport'],
    ],
  },
  {
    key: 'smor',
    prompt: 'Og smørret?',
    answers: [
      ['tyk', 'Tykt nok til tandaftryk'],
      ['tynd', 'Et tyndt, pænt lag'],
      ['ingen', 'Smør? Det opdager jeg ikke'],
    ],
  },
  {
    key: 'ost',
    prompt: 'Hvilken ost skal på?',
    answers: [
      ['lagret', 'Lagret og nøddeagtig, som vesterhavsost'],
      ['knas', 'Gammel ost med knas'],
      ['mild', 'Mild og klassisk, som danbo'],
      ['meget', 'Ligeglad, bare der er meget'],
    ],
  },
  {
    key: 'kit',
    prompt: 'Skal der noget til?',
    answers: [
      ['kit', 'Kaffe og noget sødt. Hele kittet'],
      ['kaffe', 'Bare en kop kaffe'],
      ['nej', 'Nej tak, kun bollen'],
    ],
  },
  {
    key: 'pris',
    prompt: 'Hvad må den koste?',
    answers: [
      ['30', 'Under 30 kr.'],
      ['40', 'Op til 40 kr.'],
      ['alt', 'Det må den koste'],
    ],
  },
  {
    key: 'hvor',
    prompt: 'Hvor skal den spises?',
    answers: [
      ['her', 'Lige her, nær mig'],
      ['kbh', 'I København'],
      ['aarhus', 'I Aarhus'],
      ['dk', 'Hvor som helst i Danmark'],
    ],
  },
];

export const BUN_TYPES = {
  purist: [
    'Bollepuristen',
    'Du smager forskel på en god og en fantastisk bolle. Bollen er det hele.',
  ],
  smor: ['Smørelskeren', 'Kan man ikke se tandaftryk, er der for lidt smør.'],
  ost: ['Ostehovedet', 'For dig er bollen bare en tallerken til osten.'],
  kit: ['Kittets mester', 'Bolle, kaffe og noget sødt. Det er et måltid, ikke en snack.'],
  spar: ['Sparebollen', 'Den bedste bolle er den, der efterlader råd til en bolle mere.'],
  balance: ['Balancekunstneren', 'Bolle, smør og ost skal spille sammen. Ingen må stjæle showet.'],
};

export const BUN_COLORS = { perfekt: '#D9944F', holde: '#E0AA72', ligeglad: '#EBC896' };
export const CHEESE_COLORS = {
  lagret: '#F7C548',
  knas: '#F2A93B',
  mild: '#FBE38E',
  meget: '#F7C548',
};

const CATEGORY_WEIGHTS = {
  bolle: { perfekt: 3, holde: 1.2, ligeglad: 0.4 },
  smor: { tyk: 2.5, tynd: 1, ingen: 0.3 },
  ost: { lagret: 2, knas: 2, mild: 2, meget: 3 },
};

const CHEESE_PATTERNS = {
  lagret: /vesterhav|comte|fyrtarn|ravost|midsommer|havgus|koryfe|hoost|henrykt|sobo/,
  knas: /knas|krystal|cheddar/,
  mild: /danbo|havarti|gouda|klovborg|smorost|emment/,
};

const PRICE_LIMITS = { 30: 30, 40: 40 };

export const quiz = {
  answers: {},
  step: 0,
  position: null,
  topPicks: [],
  shownPick: 0,
  scene: null,
};

export const bunTypeFor = answers => {
  if (answers.kit === 'kit') return 'kit';
  if (answers.pris === '30') return 'spar';
  const traits = [
    ['purist', answers.bolle === 'perfekt'],
    ['smor', answers.smor === 'tyk'],
    ['ost', answers.ost === 'meget'],
  ].filter(trait => trait[1]);
  if (!traits.length) return 'ost';
  return traits.length === 1 ? traits[0][0] : 'balance';
};

const cheeseBonus = (pattern, cheeses) => {
  if (pattern.test(cheeses)) return 0.45;
  return cheeses.trim() ? -0.25 : 0;
};

export const scorePlace = place => {
  const visit = place.besog[0];
  const answers = quiz.answers;
  if (visit.bolle == null || visit.ost == null || visit.smor == null) return null;
  const weights = {
    bolle: CATEGORY_WEIGHTS.bolle[answers.bolle],
    smor: CATEGORY_WEIGHTS.smor[answers.smor],
    ost: CATEGORY_WEIGHTS.ost[answers.ost],
  };
  let sum = weights.bolle * visit.bolle + weights.smor * visit.smor + weights.ost * visit.ost;
  let totalWeight = weights.bolle + weights.smor + weights.ost;
  if (answers.kit !== 'nej') {
    sum += 1.2 * (visit.kaffe ?? 3.5);
    totalWeight += 1.2;
  }
  if (answers.kit === 'kit') {
    sum += 1.2 * (visit.sodt ?? 3.5);
    totalWeight += 1.2;
  }
  let score = sum / totalWeight;
  const cheeses = normalizeSearchText(place.besog.map(other => other.ostetype || '').join(' '));
  if (CHEESE_PATTERNS[answers.ost]) score += cheeseBonus(CHEESE_PATTERNS[answers.ost], cheeses);
  const maxPrice = PRICE_LIMITS[answers.pris];
  if (maxPrice) score -= visit.pris == null ? 0.15 : Math.max(0, visit.pris - maxPrice) * 0.07;
  if (quiz.position) score -= Math.min(distanceInMeters(quiz.position, place) / 1000, 12) * 0.1;
  return score;
};

export const reasonsFor = place => {
  const visit = place.besog[0];
  const answers = quiz.answers;
  const reasons = [`BMO-score ${oneDecimal(visit.bmo)}`];
  if (answers.bolle === 'perfekt') reasons.push(`Bollen fik ${oneDecimal(visit.bolle)} af 6`);
  if (answers.smor === 'tyk') reasons.push(`Smørret fik ${oneDecimal(visit.smor)} af 6`);
  const cheese = place.besog.find(other => other.ostetype)?.ostetype;
  reasons.push(
    cheese && answers.ost !== 'meget' ? `Med ${cheese}` : `Osten fik ${oneDecimal(visit.ost)} af 6`,
  );
  if (answers.kit === 'kit' && visit.kit != null)
    reasons.push(`Hele kittet fik ${oneDecimal(visit.kit)}`);
  if (visit.pris != null && answers.pris !== 'alt')
    reasons.push(`Koster ${formatPrice(visit.pris)}`);
  if (quiz.position)
    reasons.push(`${formatLongDistance(distanceInMeters(quiz.position, place))} fra dig`);
  return reasons.slice(0, 4);
};
