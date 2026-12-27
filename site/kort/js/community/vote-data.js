import { pageStorage } from '../../../assets/js/core/storage.js';
import { map } from '../map/map.js';
import { EMPTY_COLLECTION } from '../map/style.js';
import { state } from '../core/state.js';
import { PLACE_SLUGS } from '../places/places.js';
import { normalizeSearchText } from '../core/words.js';

export const VOTE_API = '/api/stem.php';
export const KIND_LABELS = { c: 'Café', b: 'Bageri', k: 'Konditori', r: 'Kaffebar' };

export const vote = {
  candidates: null,
  candidatesBySlug: null,
  data: null,
  counts: new Map(),
  fetchedAt: 0,
  clockSkew: 0,
  pollTimer: 0,
  activeSlug: null,
  cameFrom: null,
  returnTo: null,
  renderedOpen: null,
};

export const voteElements = {
  race: null,
  emptyNote: null,
  clock: null,
  count: null,
  searchInput: null,
};

export const isVoteView = () => state.view === 'stem' || state.view === 'kandidat';

export const candidateBunNumber = slug => {
  let hash = 0;
  for (const char of slug) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return (hash % 6) + 1;
};

export const loadCandidates = async () => {
  if (!vote.candidates) {
    const { kandidater } = await import('../../kandidater.js');
    const all = kandidater.map(([slug, name, city, kind, lat, lon, locationCount]) => ({
      slug,
      name,
      city,
      kind,
      lat,
      lon,
      locationCount: locationCount || 1,
      searchText: normalizeSearchText(`${name} ${city}`),
    }));
    const reviewed = new Set(PLACE_SLUGS);
    vote.candidates = all.filter(candidate => !reviewed.has(candidate.slug));
    vote.candidatesBySlug = new Map(all.map(candidate => [candidate.slug, candidate]));
  }
  return vote.candidates;
};

export const setVoteData = data => {
  vote.data = data;
  vote.counts = new Map(data.stemmer);
  vote.fetchedAt = Date.now();
  vote.clockSkew = data.nu * 1000 - Date.now();
};

export const fetchVoteData = async fresh => {
  if (!fresh && vote.data && Date.now() - vote.fetchedAt < 10000) return vote.data;
  try {
    const response = await fetch(VOTE_API, { cache: 'no-store' });
    if (response.ok) setVoteData(await response.json());
  } catch {}
  return vote.data;
};

export const myVote = () => {
  const stored = pageStorage.read('bmo-stem');
  return stored && vote.data && stored.runde === vote.data.runde ? stored.sted : null;
};

export const timeLeft = () => {
  const minutes = Math.ceil((vote.data.slut * 1000 - Date.now() - vote.clockSkew) / 60000);
  if (minutes <= 0) return 'Afstemningen er slut';
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days >= 2) return `${days} dage tilbage`;
  if (hours >= 1) return `${hours} t og ${minutes % 60} min tilbage`;
  return `${minutes} min tilbage`;
};

export const lastResult = () => {
  const previous = vote.data?.forrige;
  if (!previous) return null;
  const leader = previous.top[0];
  return {
    current: previous.runde === vote.data.runde,
    round: previous.runde,
    winner: leader && leader[1] >= vote.data.min ? leader : null,
    top: previous.top,
  };
};

export const currentStanding = () => {
  if (!vote.data) return [];
  if (vote.data.aaben) return vote.data.stemmer;
  return lastResult()?.current ? lastResult().top : [];
};

export const updateCandidateMarkers = () => {
  const source = map.getSource('kandidater');
  if (!source) return;
  if (!vote.candidatesBySlug || !isVoteView()) {
    source.setData(EMPTY_COLLECTION);
    return;
  }
  const standing = currentStanding();
  const votes = new Map(standing);
  const shown = new Set(standing.slice(0, 5).map(entry => entry[0]));
  if (vote.activeSlug) shown.add(vote.activeSlug);
  source.setData({
    type: 'FeatureCollection',
    features: [...shown]
      .filter(slug => vote.candidatesBySlug.has(slug))
      .map(slug => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [vote.candidatesBySlug.get(slug).lon, vote.candidatesBySlug.get(slug).lat],
        },
        properties: {
          s: slug,
          b: candidateBunNumber(slug),
          n: String(votes.get(slug) || 0),
          v: slug === vote.activeSlug ? 1 : 0,
        },
      })),
  });
};

export const resetVote = () => {
  clearTimeout(vote.pollTimer);
  vote.activeSlug = null;
  vote.returnTo = null;
  voteElements.race = null;
  voteElements.emptyNote = null;
  voteElements.clock = null;
  voteElements.count = null;
  voteElements.searchInput = null;
  updateCandidateMarkers();
};
