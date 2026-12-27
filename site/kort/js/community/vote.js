import { shareOrCopy } from '../../../assets/js/core/share.js';
import { make } from '../../../assets/js/core/elements.js';
import { pageStorage } from '../../../assets/js/core/storage.js';
import {
  FALLBACK_ERROR,
  pendingChallenges,
  postJson,
  startChallenge,
  submitWithProof,
} from '../../../assets/js/core/proof-of-work.js';
import { formatVoteCount, monthName, nextMonthName } from '../core/words.js';
import { launchConfetti } from '../core/confetti.js';
import {
  SHARE_ICON,
  createBunImage,
  createButton,
  createExternalLink,
  createIcon,
  directionsUrl,
  flashCopied,
} from '../core/parts.js';
import {
  createBackButton,
  deselectPlace,
  flyToPlace,
  openSheet,
  replaceSheetContent,
  resizeSheetAround,
  setAddress,
  sheet,
  sheetContent,
  updateToolbarButtons,
} from '../core/panel.js';
import { PLACE_SLUGS, showPlace } from '../places/places.js';
import { actions, state } from '../core/state.js';
import { browserId, isIdKept } from './browser-id.js';
import {
  KIND_LABELS,
  VOTE_API,
  candidateBunNumber,
  currentStanding,
  fetchVoteData,
  isVoteView,
  loadCandidates,
  myVote,
  setVoteData,
  updateCandidateMarkers,
  vote,
  voteElements,
} from './vote-data.js';
import { renderRace, renderVoteOverview, updateClock } from './vote-overview.js';

const ERROR_MESSAGES = {
  rate: 'Du har stemt mange gange på kort tid. Prøv igen senere.',
  igen: 'Der er allerede stemt mange gange på stedet fra dit netværk denne måned.',
  travlt: 'Der er kommet usædvanligt mange stemmer i dag. Prøv igen i morgen.',
  lukket: 'Afstemningen er slut. En ny starter den 1.',
};

const ONE_VOTE_RULE =
  'Én stemme pr. browser om måneden, og du kan flytte den, indtil afstemningen slutter.';

const NOT_KEPT =
  'Din browser kan ikke huske din stemme. Du kan flytte eller fortryde den, så længe kortet er åbent.';

const isVoteFor = slug => answer => Array.isArray(answer.stemmer) && answer.din === slug;

const updateCandidateCount = () => {
  if (!voteElements.count || !vote.activeSlug) return;
  const standing = currentStanding();
  const votes = new Map(standing).get(vote.activeSlug) || 0;
  const rank = standing.findIndex(entry => entry[0] === vote.activeSlug);
  if (!votes) {
    voteElements.count.textContent = 'Ingen stemmer endnu';
    return;
  }
  const position =
    rank >= 0 && rank < 5 ? `, nr. ${rank + 1}${vote.data.aaben ? ' lige nu' : ''}` : '';
  voteElements.count.textContent = `${formatVoteCount(votes)}${position}`;
};

const castVote = async (candidate, button, status) => {
  const label = button.textContent;
  const hadFocus = document.activeElement === button;
  button.disabled = true;
  button.textContent = 'Sender…';
  status.textContent = '';
  try {
    const result = await submitWithProof(
      { action: 'stem', enhed: browserId(), sted: candidate.slug },
      VOTE_API,
      isVoteFor(candidate.slug),
    );
    setVoteData(result);
    pageStorage.write('bmo-stem', { runde: result.runde, sted: result.din });
    if (state.view === 'kandidat' && vote.activeSlug === candidate.slug) {
      renderCandidate(candidate, false, `Tak! Din stemme på ${candidate.name} er talt med.`);
      if (voteElements.count) launchConfetti(voteElements.count);
      if (hadFocus) sheetContent.querySelector('h2')?.focus({ preventScroll: true });
    }
    updateCandidateMarkers();
  } catch (error) {
    status.textContent = ERROR_MESSAGES[error.code] || FALLBACK_ERROR;
    button.textContent = label;
    button.disabled = false;
  }
};

const shareCandidateButton = candidate => {
  const button = createButton('ig alt del');
  button.append(createIcon(...SHARE_ICON), 'Del');
  button.addEventListener('click', async () => {
    const url = `${location.origin}/kort/#stem/${candidate.slug}`;
    const text = `Stem på ${candidate.name} som BMO's næste bolle`;
    if (
      (await shareOrCopy({ title: 'Folkets næste bolle', text, url }, `${text}: ${url}`)) ===
      'copied'
    )
      flashCopied(button);
  });
  return button;
};

const candidateHeader = (candidate, heading) => {
  const header = make('header');
  const details = make('div');
  details.append(
    make('span', 'kandidat-skilt', 'Ikke anmeldt endnu'),
    heading,
    make(
      'p',
      'sub',
      candidate.locationCount > 1
        ? `Kæde med ${candidate.locationCount} steder i København`
        : `${KIND_LABELS[candidate.kind]}, ${candidate.city}`,
    ),
  );
  header.append(createBunImage(candidateBunNumber(candidate.slug), 56, 56), details);
  return header;
};

const voteControls = (candidate, mySlug, status) => {
  if (mySlug === candidate.slug) {
    const withdrawButton = createButton('ryd', 'Fortryd min stemme');
    withdrawButton.addEventListener('click', () => withdrawVote(withdrawButton, status));
    return [make('span', 'din-maerke', 'Din stemme'), withdrawButton];
  }
  const voteButton = createButton(
    'ig stem-knap',
    mySlug ? 'Flyt min stemme hertil' : `Stem på ${candidate.name}`,
  );
  voteButton.addEventListener('click', () => castVote(candidate, voteButton, status));
  return [voteButton];
};

const candidateButtons = (candidate, mySlug, status) => {
  const buttons = make('div', 'tak-knapper');
  if (vote.data?.aaben) buttons.append(...voteControls(candidate, mySlug, status));
  buttons.append(shareCandidateButton(candidate));
  if (candidate.locationCount === 1)
    buttons.append(
      createExternalLink('ig alt', 'Vis rute', directionsUrl(candidate.lat, candidate.lon)),
    );
  return buttons;
};

const candidateBackButton = () => {
  const from = vote.returnTo;
  return from
    ? createBackButton(from.navn, () => showPlace(from, false))
    : createBackButton('Folkets næste bolle', e => openVote(e.detail === 0));
};

const ruleText = (candidate, mySlug) => {
  const { aaben, runde } = vote.data;
  if (!aaben)
    return `Afstemningen for ${monthName(runde)} er slut. Næste starter 1. ${nextMonthName(runde)}.`;
  if (mySlug && !isIdKept()) return NOT_KEPT;
  const myCandidate = mySlug && mySlug !== candidate.slug && vote.candidatesBySlug.get(mySlug);
  return myCandidate ? `Du har stemt på ${myCandidate.name}. ${ONE_VOTE_RULE}` : ONE_VOTE_RULE;
};

const renderCandidate = (candidate, fromKeyboard, message) => {
  const mySlug = myVote();
  const section = make('section', 'stem kandidat');
  const heading = make('h2', null, candidate.name);
  const status = make('p', 'status', message || '');
  vote.renderedOpen = vote.data?.aaben ?? null;
  heading.tabIndex = -1;
  status.setAttribute('aria-live', 'polite');
  voteElements.count = make('p', 'stem-tal');
  section.append(
    candidateBackButton(),
    candidateHeader(candidate, heading),
    voteElements.count,
    candidateButtons(candidate, mySlug, status),
    status,
  );
  if (vote.data) section.append(make('p', 'fint', ruleText(candidate, mySlug)));
  replaceSheetContent(() => sheetContent.replaceChildren(section));
  updateCandidateCount();
  if (fromKeyboard) heading.focus({ preventScroll: true });
};

export const withdrawVote = async (button, status) => {
  if (!button.dataset.sikker) {
    button.dataset.sikker = '1';
    button.textContent = 'Tryk igen for at fortryde';
    return;
  }
  button.disabled = true;
  try {
    const withdrawal = { action: 'fortryd', enhed: browserId() };
    setVoteData(await postJson(withdrawal, VOTE_API, isVoteFor(null)));
    pageStorage.write('bmo-stem', null);
    if (state.view === 'kandidat' && vote.candidatesBySlug.get(vote.activeSlug))
      renderCandidate(
        vote.candidatesBySlug.get(vote.activeSlug),
        false,
        'Din stemme er trukket tilbage.',
      );
    else if (state.view === 'stem') renderVoteOverview();
    updateCandidateMarkers();
  } catch (error) {
    status.textContent = ERROR_MESSAGES[error.code] || FALLBACK_ERROR;
    button.disabled = false;
  }
};

const refreshVote = () => {
  if (!vote.data) return;
  if (state.view === 'stem') {
    if (vote.data.aaben !== vote.renderedOpen || !voteElements.race) return renderVoteOverview();
    const standing = currentStanding().slice(0, 5);
    resizeSheetAround(() => {
      voteElements.race.hidden = !standing.length;
      if (voteElements.emptyNote) voteElements.emptyNote.hidden = Boolean(standing.length);
      renderRace(voteElements.race, standing);
      updateClock();
    });
  } else if (state.view === 'kandidat') {
    const candidate = vote.candidatesBySlug.get(vote.activeSlug);
    if (vote.data.aaben !== vote.renderedOpen && candidate) return renderCandidate(candidate);
    updateCandidateCount();
  }
  updateCandidateMarkers();
};

const schedulePoll = () => {
  clearTimeout(vote.pollTimer);
  vote.pollTimer = setTimeout(async () => {
    if (!isVoteView()) return;
    if (document.visibilityState === 'visible') {
      await fetchVoteData(true);
      refreshVote();
    }
    schedulePoll();
  }, 15000);
};

const showVoteView = (label, hash) => {
  deselectPlace();
  state.cameFromList = false;
  updateToolbarButtons();
  sheet.setAttribute('aria-label', label);
  setAddress(hash);
};

const prepareVoteChallenge = () => {
  if (vote.data?.aaben && !pendingChallenges[VOTE_API]) startChallenge(VOTE_API);
};

export const openVote = async fromKeyboard => {
  if (state.view === 'liste' || state.view === 'mere') {
    if (state.view === 'liste') state.listScrollTop = sheetContent.scrollTop;
    vote.cameFrom = state.view;
  } else if (!isVoteView()) vote.cameFrom = null;
  state.view = 'stem';
  vote.activeSlug = null;
  vote.returnTo = null;
  showVoteView('Folkets næste bolle', '#stem');
  const ready = Boolean(vote.data && vote.candidates);
  renderVoteOverview(fromKeyboard && ready, !ready);
  openSheet();
  updateCandidateMarkers();
  await Promise.all([loadCandidates().catch(() => {}), fetchVoteData(true)]);
  if (state.view !== 'stem') return;
  if (ready) refreshVote();
  else renderVoteOverview(fromKeyboard);
  prepareVoteChallenge();
  updateCandidateMarkers();
  schedulePoll();
};

export const openCandidate = async (
  slug,
  flight = false,
  fromKeyboard = false,
  returnTo = null,
) => {
  const reviewed = PLACE_SLUGS.indexOf(slug);
  if (reviewed >= 0) {
    actions.openPlace(reviewed, flight, fromKeyboard);
    return;
  }
  await loadCandidates().catch(() => {});
  const candidate = vote.candidatesBySlug?.get(slug);
  if (!candidate) {
    openVote(fromKeyboard);
    return;
  }
  if (!isVoteView()) vote.cameFrom = null;
  state.view = 'kandidat';
  vote.activeSlug = slug;
  vote.returnTo = returnTo;
  showVoteView(candidate.name, `#stem/${slug}`);
  if (!vote.data) await fetchVoteData();
  if (state.view !== 'kandidat' || vote.activeSlug !== slug) return;
  renderCandidate(candidate, fromKeyboard);
  openSheet();
  updateCandidateMarkers();
  if (flight) flyToPlace(candidate, flight);
  prepareVoteChallenge();
  schedulePoll();
};
