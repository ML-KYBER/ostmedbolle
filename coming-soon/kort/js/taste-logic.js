export const AXES = [
  { key: 'bolle', label: 'Bolle' },
  { key: 'smor', label: 'Smør' },
  { key: 'ost', label: 'Ost' },
  { key: 'pris', label: 'Pris' },
  { key: 'eventyr', label: 'Eventyrlyst' },
];
export const SHARE_URL = 'https://ostmedbolle.dk/kort/#smagsprofil';
export const RECOMMENDATION_COUNT = 3;

const CENTRE = { lat: 55.676, lon: 12.568 };
const MAX_KM = 40;
const MAX_GRADE = 6;
const PRICE_FLOOR = 20;
const PRICE_SPAN = 40;
const GRADE_GAP = 0.3;
const PRICE_GAP = 2;
const ADVENTURE_GAP = 0.12;
const PRICE_BAND = 10;
const MIN_RADIUS_KM = 8;
const RADIUS_FACTOR = 1.5;
const TASTE_WEIGHT = 0.3;
const GRADE_KEYS = ['bolle', 'smor', 'ost'];

const mean = values =>
  values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;

const clamp = value => Math.min(1, Math.max(0, value));

const isGrade = value => typeof value === 'number' && value >= 1 && value <= MAX_GRADE;

const isPrice = value => typeof value === 'number' && value >= 5 && value <= 250;

export const kmFromCentre = place => {
  const radians = Math.PI / 180,
    haversine =
      Math.sin(((place.lat - CENTRE.lat) * radians) / 2) ** 2 +
      Math.cos(CENTRE.lat * radians) *
        Math.cos(place.lat * radians) *
        Math.sin(((place.lon - CENTRE.lon) * radians) / 2) ** 2;
  return Math.min(MAX_KM, 12742 * Math.asin(Math.sqrt(haversine)));
};

const sampleOf = (place, visit, weight = 1) => ({
  bolle: visit.bolle ?? null,
  smor: visit.smor ?? null,
  ost: visit.ost ?? null,
  pris: visit.pris ?? null,
  km: kmFromCentre(place),
  weight,
});

const blend = samples => {
  if (!samples.length) return null;
  const result = { count: samples.length, maxKm: Math.max(...samples.map(s => s.km)) };
  for (const key of [...GRADE_KEYS, 'pris', 'km']) {
    const used = samples.filter(s => s[key] != null && s.weight > 0),
      total = used.reduce((sum, s) => sum + s.weight, 0);
    result[key] = total ? used.reduce((sum, s) => sum + s[key] * s.weight, 0) / total : null;
  }
  return result;
};

export const bmoProfile = steder => {
  const profile = blend(steder.flatMap(place => place.besog.map(visit => sampleOf(place, visit))));
  profile.km = mean(steder.map(kmFromCentre));
  return profile;
};

export const userProfile = ({ ratings, quiz }, steder) => {
  const bySlug = new Map(steder.map(place => [place.slug, place])),
    samples = [];
  for (const [slug, rating] of Object.entries(ratings || {})) {
    const place = bySlug.get(slug),
      grades = rating?.k;
    if (!place || !grades || !GRADE_KEYS.every(key => isGrade(grades[key]))) continue;
    samples.push({
      bolle: grades.bolle,
      smor: grades.smor,
      ost: grades.ost,
      pris: isPrice(rating.pris) ? rating.pris : (place.besog[0].pris ?? null),
      km: kmFromCentre(place),
      weight: 1,
    });
  }
  const quizPlace = quiz && bySlug.get(quiz.slug);
  if (quizPlace) samples.push(sampleOf(quizPlace, quizPlace.besog[0]));
  return blend(samples);
};

export const communityProfile = (community, steder) => {
  const samples = [];
  let crowdScore = 0,
    bmoScore = 0;
  for (const place of steder) {
    const entry = community?.[place.slug];
    if (!Array.isArray(entry) || entry[1] == null || !(entry[0] > 0)) continue;
    const visit = place.besog[0];
    if (visit.bmo == null) continue;
    crowdScore += entry[0] * entry[1];
    bmoScore += entry[0] * visit.bmo;
    samples.push(sampleOf(place, visit, entry[0]));
  }
  if (!samples.length) return null;
  const level = crowdScore / bmoScore,
    profile = blend(samples);
  for (const key of GRADE_KEYS)
    if (profile[key] != null) profile[key] = Math.min(MAX_GRADE, profile[key] * level);
  return profile;
};

export const axisValues = profile => [
  profile.bolle == null ? null : profile.bolle / MAX_GRADE,
  profile.smor == null ? null : profile.smor / MAX_GRADE,
  profile.ost == null ? null : profile.ost / MAX_GRADE,
  profile.pris == null ? null : clamp((profile.pris - PRICE_FLOOR) / PRICE_SPAN),
  profile.km == null ? null : Math.sqrt(profile.km / MAX_KM),
];

const CATEGORY_LINES = {
  bolle: ['Du er mere bollemenneske end BMO', 'Du er strengere ved bollen end BMO'],
  smor: ['Du er mere smørmenneske end BMO', 'Du er strengere ved smørret end BMO'],
  ost: ['Du er mere ostemenneske end BMO', 'Du er strengere ved osten end BMO'],
};

const categoryLine = (user, bmo) => {
  const gaps = GRADE_KEYS.filter(key => user[key] != null).map(key => [key, user[key] - bmo[key]]);
  if (!gaps.length) return null;
  const [key, gap] = gaps.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  if (Math.abs(gap) < GRADE_GAP) return 'Du smager næsten som BMO';
  return CATEGORY_LINES[key][gap > 0 ? 0 : 1];
};

const priceLine = (user, bmo, crowd) => {
  const [base, name] = crowd?.pris != null ? [crowd, 'de boller, folk bedømmer'] : [bmo, 'BMO'];
  if (user.pris == null || base.pris == null) return null;
  const gap = Math.round(user.pris - base.pris);
  if (Math.abs(gap) < PRICE_GAP) return `Du betaler lige så meget som ${name}`;
  return gap > 0
    ? `Du betaler gerne ${gap} kr. mere end ${name}`
    : `Du betaler ${-gap} kr. mindre end ${name}`;
};

const adventureLine = (user, bmo) => {
  const gap = axisValues(user)[4] - axisValues(bmo)[4];
  if (gap >= ADVENTURE_GAP) return 'Du tager gerne længere efter en bolle end BMO';
  if (gap <= -ADVENTURE_GAP) return 'Du holder dig til boller tæt på centrum';
  return 'Du tager lige så langt efter en bolle som BMO';
};

export const verdicts = ({ user, bmo, crowd, quiz }) => {
  if (!user) return [];
  const type = quiz?.typeNavn ? `Din bolletype: ${quiz.typeNavn}` : null;
  return [categoryLine(user, bmo), priceLine(user, bmo, crowd), type, adventureLine(user, bmo)]
    .filter(Boolean)
    .slice(0, 3);
};

export const recommendations = ({ user, ratings, steder, limit = RECOMMENDATION_COUNT }) => {
  if (!user) return [];
  const rated = new Set(Object.keys(ratings || {})),
    radius = Math.max(MIN_RADIUS_KM, RADIUS_FACTOR * user.maxKm),
    known = GRADE_KEYS.filter(key => user[key] != null),
    overall = mean(known.map(key => user[key])),
    candidates = steder
      .map((place, index) => ({ place, index, visit: place.besog[0] }))
      .filter(c => !c.place.lukket && !rated.has(c.place.slug) && c.visit.bmo != null);
  const rank = c => {
    const grades = GRADE_KEYS.map(key => c.visit[key]);
    if (grades.some(g => g == null)) return c.visit.bmo;
    const placeMean = mean(grades);
    const fit = GRADE_KEYS.reduce(
      (sum, key, i) =>
        user[key] == null ? sum : sum + (user[key] - overall) * (grades[i] - placeMean),
      0,
    );
    return c.visit.bmo + TASTE_WEIGHT * fit;
  };
  const inBand = c =>
    user.pris == null || (c.visit.pris != null && Math.abs(c.visit.pris - user.pris) <= PRICE_BAND);
  const near = c => kmFromCentre(c.place) <= radius;
  const chosen = [];
  for (const test of [c => inBand(c) && near(c), near, () => true]) {
    const pool = candidates
      .filter(c => test(c) && !chosen.includes(c))
      .sort((a, b) => rank(b) - rank(a) || a.place.navn.localeCompare(b.place.navn, 'da'));
    chosen.push(...pool.slice(0, limit - chosen.length));
    if (chosen.length >= limit) break;
  }
  return chosen.map(c => c.index);
};

export const shareText = lines => [...lines, `Min smagsprofil: ${SHARE_URL}`].join('\n');
