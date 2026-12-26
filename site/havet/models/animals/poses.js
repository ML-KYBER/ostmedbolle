export const createPoses = names => {
  const weights = Object.fromEntries(names.map(name => [name, 0]));
  const first = names[0];
  weights[first] = 1;
  return {
    weights,
    names,
    pose(name, amount = 1) {
      const chosen = name in weights ? name : first;
      const share = Math.min(1, Math.max(0, amount));
      let rest = 0;
      for (const other of names) if (other !== chosen) rest += weights[other];
      if (rest > 0) for (const other of names) weights[other] *= (1 - share) / rest;
      weights[chosen] = share;
      if (rest === 0 && chosen !== first) weights[first] = 1 - share;
      if (rest === 0 && chosen === first) weights[first] = 1;
    },
  };
};
