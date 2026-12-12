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

export const setSort = (q, kind, superlative = false) => {
  if (q.sort === null || (q.sort === 'score' && kind !== 'score')) q.sort = kind;
  if (superlative) q.superlative = true;
};

export const addUnique = (list, value) => {
  if (!list.includes(value)) list.push(value);
};
