export const emptyQuery = () => ({
  areas: [],
  copenhagen: false,
  cheeses: [],
  openNow: false,
  near: false,
  minVisits: 0,
  where: [],
  sort: null,
  superlative: false,
  limit: null,
  singular: false,
  plural: false,
  random: false,
  unknown: [],
  understood: 0,
});

export const setSort = (query, kind, superlative = false) => {
  if (query.sort === null || (query.sort === 'score' && kind !== 'score')) query.sort = kind;
  if (superlative) query.superlative = true;
};

export const addUnique = (list, value) => {
  if (!list.includes(value)) list.push(value);
};
