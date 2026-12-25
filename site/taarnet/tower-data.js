export const CHEESE_KINDS = ['plain', 'mild', 'vesterhav', 'aged', 'alpine', 'vegan'];

const TOP_GRADE = 6;
const KIND_RULES = [
  ['vegan', /vegansk/i],
  ['alpine', /emment|comt|gouda|gruy/i],
  ['vesterhav', /vesterhav|fyrt[åa]rn|tanges/i],
  ['aged', /gammel|knas|krystal|koryf|havgus|cheddar|lagret/i],
];
const HOLED = /emment|gouda|danbo|havarti|klovborg|sm[øo]rost/i;

const share = grade => Math.min(1, Math.max(0, (Number(grade) || 0) / TOP_GRADE));

const kindOf = cheeseType => {
  if (!cheeseType) return 0;
  const rule = KIND_RULES.find(([, pattern]) => pattern.test(cheeseType));
  return CHEESE_KINDS.indexOf(rule ? rule[0] : 'mild');
};

const seedOf = slug => {
  let seed = 2166136261;
  for (let i = 0; i < slug.length; i++) seed = Math.imul(seed ^ slug.charCodeAt(i), 16777619);
  return (seed >>> 8) & 0xffff;
};

const totalOf = visit => (Number.isFinite(visit.bmo) ? visit.bmo : 0);

const sculptureOf = (place, visit) => ({
  height: share(visit.bolle),
  butter: share(visit.smor),
  cheese: share(visit.ost),
  kind: kindOf(visit.ostetype),
  holes: Boolean(visit.ostetype) && HOLED.test(visit.ostetype),
  tag: visit.pris != null,
  cloth: Boolean(place.lukket),
  earlier: place.besog.length > 1 ? share(totalOf(place.besog[1])) : null,
  seed: seedOf(String(place.slug ?? '')),
});

const nicheOf = place => {
  const visit = place.besog[0];
  return {
    index: -1,
    slug: place.slug,
    name: place.navn,
    area: place.by,
    total: totalOf(visit),
    bun: visit.bolle,
    butter: visit.smor,
    cheese: visit.ost,
    cheeseType: visit.ostetype ?? null,
    price: visit.pris ?? null,
    date: visit.dato,
    link: visit.link ?? null,
    closed: Boolean(place.lukket),
    earlier: place.besog.slice(1).map(earlier => ({ date: earlier.dato, total: totalOf(earlier) })),
    sculpture: sculptureOf(place, visit),
  };
};

const inOrder = (a, b) => {
  if (a < b) return -1;
  return a > b ? 1 : 0;
};

const byTotalThenAge = (a, b) =>
  a.total - b.total || inOrder(a.date, b.date) || inOrder(a.slug, b.slug);

const landingsOf = niches => {
  const landings = [];
  let reached = niches.length ? Math.floor(niches[0].total) : 0;
  for (const niche of niches) {
    const score = Math.floor(niche.total);
    if (score > reached) {
      landings.push({ score, index: niche.index });
      reached = score;
    }
  }
  return landings;
};

export const towerFrom = places => {
  const niches = places
    .filter(place => place.besog?.length)
    .map(nicheOf)
    .sort(byTotalThenAge);
  niches.forEach((niche, index) => (niche.index = index));
  return { niches, landings: landingsOf(niches) };
};
