import { make } from '../../../assets/js/core/elements.js';
import { storage } from '../../../assets/js/core/storage.js';
import { steder } from '../../../assets/js/places/place-data.js';
import {
  SEARCH_ICON,
  createBunImage,
  createButton,
  createIcon,
  createPrivacyNote,
} from '../core/parts.js';
import {
  formatPlaceCount,
  formatVoteCount,
  monthName,
  nextMonthName,
  normalizeSearchText,
} from '../core/words.js';
import { reducedMotion } from '../core/page.js';
import { launchConfetti } from '../core/confetti.js';
import { createReturnButton, replaceSheetContent, sheetContent } from '../core/panel.js';
import { actions } from '../core/state.js';
import {
  KIND_LABELS,
  candidateBunNumber,
  currentStanding,
  lastResult,
  myVote,
  timeLeft,
  vote,
  voteElements,
} from './vote-data.js';

const CLOSING_DAY = new Intl.DateTimeFormat('da-DK', {
  timeZone: 'Europe/Copenhagen',
  day: 'numeric',
  month: 'long',
});

const PRIVACY_TEXT =
  'Anonymt: intet navn, intet login og ingen cookies. Hver browser har én stemme om måneden, som kan flyttes eller trækkes tilbage, indtil afstemningen slutter. Der kan kun komme få stemmer på samme sted fra samme netværk, og en lille regneopgave i din browser holder robotter ude. Steder fra OpenStreetMap. ';

const candidateNameButton = (slug, text) => {
  const button = createButton('navn-knap', text);
  button.addEventListener('click', e => actions.openCandidate(slug, 'fly', e.detail === 0));
  return button;
};

const whereabouts = candidate => {
  if (!candidate) return '';
  return candidate.locationCount > 1 ? `${candidate.locationCount} steder` : candidate.city;
};

const raceRow = (slug, votes, rank, maxVotes) => {
  const candidate = vote.candidatesBySlug.get(slug);
  const item = make('li');
  const button = createButton('rad');
  item.dataset.s = slug;
  const name = make('span', 'nv');
  const bar = make('i', 'bar');
  const fill = make('i');
  fill.style.width = `${Math.round((votes / maxVotes) * 100)}%`;
  bar.append(fill);
  name.append(
    make('b', null, candidate ? candidate.name : slug),
    make('small', null, whereabouts(candidate)),
    bar,
  );
  button.append(
    make('span', rank ? 'plads' : 'plads forst', String(rank + 1)),
    name,
    make('span', 'tal-stem', String(votes)),
  );
  button.setAttribute(
    'aria-label',
    `Nr. ${rank + 1}: ${candidate ? candidate.name : slug}, ${formatVoteCount(votes)}`,
  );
  button.addEventListener('click', e => actions.openCandidate(slug, 'fly', e.detail === 0));
  item.append(button);
  return item;
};

export const renderRace = (list, standing) => {
  const before = new Map(
    [...list.children].map(item => [
      item.dataset.s,
      {
        top: item.getBoundingClientRect().top,
        width: item.querySelector('.bar i').style.width,
      },
    ]),
  );
  const maxVotes = Math.max(1, ...standing.map(entry => entry[1]));
  list.replaceChildren(
    ...standing.map(([slug, votes], rank) => raceRow(slug, votes, rank, maxVotes)),
  );
  if (reducedMotion.matches) return;
  [...list.children].forEach((item, i) => {
    const previous = before.get(item.dataset.s);
    const fill = item.querySelector('.bar i');
    if (!before.size) {
      fill.animate(
        { width: ['0%', fill.style.width] },
        {
          duration: 900,
          delay: 120 + i * 90,
          easing: 'cubic-bezier(.2,.9,.3,1)',
          fill: 'backwards',
        },
      );
      return;
    }
    if (!previous) {
      item.animate(
        { opacity: [0, 1], transform: ['translateX(-10px)', 'none'] },
        { duration: 450, easing: 'ease-out' },
      );
      return;
    }
    const dy = previous.top - item.getBoundingClientRect().top;
    if (Math.abs(dy) > 1)
      item.animate(
        { transform: [`translateY(${dy}px)`, 'none'] },
        { duration: 650, easing: 'cubic-bezier(.3,1.3,.5,1)' },
      );
    if (previous.width !== fill.style.width)
      fill.animate(
        { width: [previous.width, fill.style.width] },
        { duration: 700, easing: 'cubic-bezier(.2,.9,.3,1)' },
      );
  });
};

const winnerBlock = result => {
  const box = make('div', result.current ? 'vinder nu' : 'vinder');
  const title = result.current ? 'Månedens vinder' : `Vinderen i ${monthName(result.round)}`;
  if (!result.winner) {
    box.append(
      make('small', null, title),
      make(
        'p',
        null,
        `Ingen vinder i ${monthName(result.round)}. Intet sted nåede ${vote.data.min} stemmer.`,
      ),
    );
    return box;
  }
  const [slug, votes] = result.winner;
  const candidate = vote.candidatesBySlug.get(slug);
  const reviewedIndex = steder.findIndex(
    place => place.slug === slug || place.folket?.[0] === result.round,
  );
  box.append(make('small', null, title));
  if (reviewedIndex >= 0) {
    const button = createButton('navn-knap', steder[reviewedIndex].navn);
    button.addEventListener('click', e => actions.openPlace(reviewedIndex, 'fly', e.detail === 0));
    box.append(button, make('p', null, `${formatVoteCount(votes)}. BMO har anmeldt den.`));
  } else
    box.append(
      candidate ? candidateNameButton(slug, candidate.name) : make('b', null, slug),
      make('p', null, `${formatVoteCount(votes)}. Venter på BMO's besøg.`),
    );
  return box;
};

const candidateRow = candidate => {
  const item = make('li');
  const button = createButton('rad');
  const name = make('span', 'nv');
  name.append(
    make('b', null, candidate.name),
    make(
      'small',
      null,
      candidate.locationCount > 1
        ? `${candidate.locationCount} steder`
        : `${KIND_LABELS[candidate.kind]}, ${candidate.city}`,
    ),
  );
  button.append(createBunImage(candidateBunNumber(candidate.slug), 44, 31), name);
  const votes = vote.counts.get(candidate.slug) || 0;
  if (votes) {
    const count = make('span', 'tal-stem', String(votes));
    count.setAttribute('aria-label', formatVoteCount(votes));
    button.append(count);
  }
  button.addEventListener('click', e =>
    actions.openCandidate(candidate.slug, 'fly', e.detail === 0),
  );
  item.append(button);
  return item;
};

const matchingCandidates = words =>
  vote.candidates
    .filter(candidate => words.every(word => candidate.searchText.includes(word)))
    .sort(
      (a, b) =>
        (vote.counts.get(b.slug) || 0) - (vote.counts.get(a.slug) || 0) ||
        a.name.localeCompare(b.name, 'da'),
    );

const matchCountText = count => (count ? formatPlaceCount(count) : 'Ingen steder passer');

const searchBlock = () => {
  const box = make('div', 'stem-soeg');
  const field = make('label', 'felt');
  const input = make('input');
  Object.assign(input, {
    type: 'search',
    placeholder: 'Søg café eller bageri',
    autocomplete: 'off',
    spellcheck: false,
    enterKeyHint: 'search',
  });
  input.setAttribute('aria-label', 'Søg blandt caféer og bagerier, BMO ikke har anmeldt');
  field.append(createIcon(...SEARCH_ICON), input);
  const count = make('p', 'antal');
  const results = make('ul', 'alle');
  count.setAttribute('aria-live', 'polite');
  const showMatches = () => {
    const words = normalizeSearchText(input.value.trim()).split(/\s+/).filter(Boolean);
    const matches = words.length ? matchingCandidates(words) : [];
    count.textContent = words.length
      ? matchCountText(matches.length)
      : `${vote.candidates.length} caféer og bagerier i København og på Frederiksberg`;
    results.replaceChildren(...matches.slice(0, 40).map(candidateRow));
  };
  input.addEventListener('input', showMatches);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') results.querySelector('button')?.click();
  });
  showMatches();
  box.append(field, count, results);
  voteElements.searchInput = input;
  return box;
};

export const updateClock = () => {
  if (!voteElements.clock || !vote.data) return;
  const closingDay = CLOSING_DAY.format(new Date(vote.data.slut * 1000));
  voteElements.clock.textContent = `Slutter ${closingDay} kl. 20. ${timeLeft()}.`;
};

const celebrate = origin => {
  if (storage.read('bmo-stem-fest') === vote.data.runde) return;
  storage.write('bmo-stem-fest', vote.data.runde);
  requestAnimationFrame(() => launchConfetti(origin));
};

const myVoteBlock = () => {
  const slug = myVote();
  const candidate = slug && vote.candidatesBySlug.get(slug);
  const box = make('div', 'din-stemme');
  if (!candidate) {
    box.hidden = true;
    return box;
  }
  const status = make('p', 'status');
  status.setAttribute('aria-live', 'polite');
  const buttons = make('div', 'tak-knapper');
  const changeButton = createButton('ig alt', 'Skift stemme');
  changeButton.addEventListener('click', () => {
    voteElements.searchInput?.focus();
    voteElements.searchInput?.scrollIntoView({
      block: 'center',
      behavior: reducedMotion.matches ? 'auto' : 'smooth',
    });
  });
  const withdrawButton = createButton('ryd', 'Fortryd min stemme');
  withdrawButton.addEventListener('click', () => actions.withdrawVote(withdrawButton, status));
  buttons.append(changeButton, withdrawButton);
  box.append(
    make('small', null, 'Din stemme'),
    candidateNameButton(candidate.slug, candidate.name),
    buttons,
    status,
  );
  return box;
};

const openVoteBlocks = standing => {
  const emptyNote = make('p', 'stem-tom', 'Ingen har stemt endnu. Bliv den første.');
  emptyNote.hidden = Boolean(standing.length);
  voteElements.emptyNote = emptyNote;
  return [emptyNote, myVoteBlock(), searchBlock()];
};

const introText = data =>
  data.aaben
    ? 'Hvor skal BMO hen næste gang? Stem på en café eller et bageri, som BMO ikke har anmeldt endnu.'
    : `Afstemningen for ${monthName(data.runde)} er slut.`;

const overviewBlocks = (data, result, standing, currentWinner) => {
  const race = make('ol', 'loeb');
  const blocks = [make('p', 'sub', introText(data))];
  race.hidden = !standing.length;
  voteElements.race = race;
  if (data.aaben) {
    voteElements.clock = make('p', 'stem-ur');
    blocks.push(voteElements.clock);
  }
  if (currentWinner) blocks.push(currentWinner);
  blocks.push(race);
  if (data.aaben) blocks.push(...openVoteBlocks(standing));
  else blocks.push(make('p', 'sub', `Næste afstemning starter 1. ${nextMonthName(data.runde)}.`));
  if (result && !result.current) blocks.push(winnerBlock(result));
  return [...blocks, createPrivacyNote(PRIVACY_TEXT)];
};

const placeholderLine = loading =>
  make(
    'p',
    'sub',
    loading ? 'Henter stemmerne…' : 'Afstemningen kan ikke hentes lige nu. Prøv igen om lidt.',
  );

export const renderVoteOverview = (fromKeyboard, loading) => {
  const { data } = vote;
  const section = make('section', 'stem');
  const heading = make('h2', null, 'Folkets næste bolle');
  const header = make('div', 'q-top');
  if (vote.cameFrom) section.append(createReturnButton(vote.cameFrom));
  heading.tabIndex = -1;
  header.append(heading, make('p', 'q-trin', data ? monthName(data.runde, true) : ''));
  section.append(header);
  Object.assign(voteElements, { race: null, emptyNote: null, clock: null, searchInput: null });
  if (!data || !vote.candidates) {
    section.append(placeholderLine(loading));
    replaceSheetContent(() => sheetContent.replaceChildren(section), { placeholder: loading });
    return;
  }
  const result = lastResult();
  const standing = currentStanding().slice(0, 5);
  const currentWinner = result?.current ? winnerBlock(result) : null;
  vote.renderedOpen = data.aaben;
  section.append(...overviewBlocks(data, result, standing, currentWinner));
  replaceSheetContent(() => sheetContent.replaceChildren(section));
  renderRace(voteElements.race, standing);
  updateClock();
  if (fromKeyboard) heading.focus({ preventScroll: true });
  if (currentWinner && result.winner) celebrate(currentWinner);
};
