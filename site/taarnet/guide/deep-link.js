const WRITE_DELAY_MS = 200;

export const linkedNiche = niches => {
  let slug = '';
  try {
    slug = decodeURIComponent(location.hash.slice(1)).toLowerCase();
  } catch {
    return null;
  }
  return niches.find(niche => niche.slug === slug) ?? null;
};

export const createLinkWriter = () => {
  let timer = 0;
  return niche => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const hash = niche ? `#${niche.slug}` : '';
      if (location.hash === hash) return;
      try {
        history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
      } catch {
        return;
      }
    }, WRITE_DELAY_MS);
  };
};
