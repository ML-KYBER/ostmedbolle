export const RATING_API = '/api/bedom.php';
export const communityScores = { bySlug: null, fetchedAt: 0, minimumCount: 5 };

export const rememberCommunityScore = (slug, entry) => {
  if (communityScores.bySlug) communityScores.bySlug[slug] = entry;
};

export const fetchCommunityScores = async () => {
  if (communityScores.bySlug && Date.now() - communityScores.fetchedAt < 60000)
    return communityScores.bySlug;
  try {
    const response = await fetch(RATING_API, { cache: 'no-store' });
    if (response.ok) {
      const data = await response.json();
      communityScores.bySlug = data.steder || {};
      communityScores.minimumCount = data.fra || communityScores.minimumCount;
      communityScores.fetchedAt = Date.now();
    }
  } catch {}
  return communityScores.bySlug || {};
};
