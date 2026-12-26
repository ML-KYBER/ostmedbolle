import { songPanel, songView } from '../core/dom.js';
import { reducedMotion } from '../core/config.js';
import {
  backButton,
  listHeading,
  nowPlaying,
  playerBar,
  songCard,
  songList,
  viewControls,
  viewCover,
  viewTitle,
} from './song-parts.js';
import { viewSeek } from './song-seek.js';

const SMOOTH = 'cubic-bezier(.22,1,.36,1)';

let moves = [];

const run = (el, frames, options) => {
  const move = el.animate(frames, options);
  moves.push(move);
  move.onfinish = () => (moves = moves.filter(other => other !== move));
  return move;
};

export const settle = () => {
  moves.forEach(move => move.cancel());
  moves = [];
};

const textBox = el => {
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect();
};

const shift = (from, to) => {
  const tilt = new DOMMatrix(getComputedStyle(songCard).transform);
  const angle = Math.atan2(-tilt.b, tilt.a);
  const dx = from.left + from.width / 2 - to.left - to.width / 2;
  const dy = from.top + from.height / 2 - to.top - to.height / 2;
  return `${dx * Math.cos(angle) - dy * Math.sin(angle)}px ${dx * Math.sin(angle) + dy * Math.cos(angle)}px`;
};

export const measureList = (trackButton, titleSource) => {
  const thumb = trackButton.querySelector('i');
  return {
    thumb,
    thumbBox: thumb.getBoundingClientRect(),
    titleBox: textBox(titleSource),
    height: songCard.offsetHeight,
    hasBar: songPanel.classList.contains('med-sang'),
  };
};

export const measureSong = () => ({
  coverBox: viewCover.getBoundingClientRect(),
  titleBox: textBox(viewTitle),
});

const growCard = (from, ride) => {
  const height = songCard.offsetHeight;
  if (Math.abs(height - from) <= 0.5) return;
  const unpin = () => {
    songView.style.removeProperty('height');
    songView.style.removeProperty('bottom');
  };
  songView.style.height = `${songCard.clientHeight}px`;
  songView.style.bottom = 'auto';
  run(songCard, { height: [`${from}px`, `${height}px`] }, ride).finished.then(unpin, unpin);
};

export const animateToSong = ({ thumb, thumbBox, titleBox, height, hasBar }) => {
  const ride = { duration: 650, easing: SMOOTH };
  growCard(height, ride);
  const song = measureSong();
  run(
    viewCover,
    {
      translate: [shift(thumbBox, song.coverBox), '0px 0px'],
      scale: [thumb.offsetWidth / viewCover.offsetWidth, 1],
      rotate: ['2deg', '0deg'],
    },
    { ...ride, composite: 'add' },
  );
  run(
    viewTitle,
    {
      translate: [shift(titleBox, song.titleBox), '0px 0px'],
      scale: [titleBox.width / song.titleBox.width, 1],
    },
    ride,
  );
  for (const part of hasBar ? [listHeading, songList, playerBar] : [listHeading, songList])
    run(
      part,
      { opacity: [1, 0], visibility: ['visible', 'visible'] },
      { duration: 220, easing: 'ease-out' },
    );
  run(thumb, { opacity: [0, 0] }, 220);
  [viewSeek.bar, viewSeek.labels, viewControls].forEach((part, i) =>
    run(
      part,
      { opacity: [0, 1], translate: ['0 .6rem', '0 0'] },
      { duration: 450, delay: 220 + i * 70, easing: SMOOTH, fill: 'backwards' },
    ),
  );
  run(
    backButton,
    { opacity: [0, 1], scale: [0.4, 1], rotate: ['-60deg', '0deg'] },
    { duration: 550, delay: 260, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' },
  );
};

const crossfade = (parts, opacity, middleAt, duration) => {
  for (const part of parts) run(part, { opacity, offset: [0, middleAt, 1] }, duration);
};

const showList = () => {
  run(
    backButton,
    {
      opacity: [1, 0],
      scale: [1, 0.4],
      rotate: ['0deg', '-60deg'],
      visibility: ['visible', 'visible'],
    },
    { duration: 280, easing: 'ease-in' },
  );
  run(
    listHeading,
    { opacity: [0, 1] },
    { duration: 420, delay: 120, easing: 'ease-out', fill: 'backwards' },
  );
  [...songList.children, playerBar].forEach((part, i) =>
    run(
      part,
      { opacity: [0, 1], translate: ['0 .75rem', '0 0'] },
      { duration: 450, delay: 140 + i * 60, easing: SMOOTH, fill: 'backwards' },
    ),
  );
};

export const animateToList = (trackButton, from) => {
  const thumb = trackButton.querySelector('i');
  const title = trackButton.querySelector('b');
  const song = measureSong();
  const thumbBox = thumb.getBoundingClientRect();
  const titleBox = textBox(title);
  const ride = { duration: 560, easing: SMOOTH };
  run(songView, { visibility: ['visible', 'visible'] }, ride.duration);
  run(
    viewCover,
    {
      translate: [shift(from.coverBox, song.coverBox), shift(thumbBox, song.coverBox)],
      scale: [from.coverBox.width / song.coverBox.width, thumb.offsetWidth / viewCover.offsetWidth],
      rotate: ['0deg', '2deg'],
    },
    { ...ride, composite: 'add' },
  );
  run(
    viewTitle,
    {
      translate: [shift(from.titleBox, song.titleBox), shift(titleBox, song.titleBox)],
      scale: [from.titleBox.width / song.titleBox.width, titleBox.width / song.titleBox.width],
    },
    ride,
  );
  crossfade([viewCover, viewTitle], [1, 1, 0], 0.7, ride.duration);
  crossfade([thumb, title], [0, 0, 1], 0.7, ride.duration);
  crossfade([viewSeek.bar, viewSeek.labels, viewControls], [1, 0, 0], 0.3, ride.duration);
  showList();
};

const glideOne = (el, from) => {
  const to = el.getBoundingClientRect();
  if (!to.width) return;
  if (!from.width) {
    el.animate(
      { opacity: [0, 1], translate: ['0 .4rem', '0 0'] },
      { duration: 450, delay: 250, easing: SMOOTH, fill: 'backwards' },
    );
    return;
  }
  const scale = from.width / to.width;
  const sized = Math.abs(scale - 1) > 0.02;
  const dx = sized ? from.left + from.width / 2 - to.left - to.width / 2 : from.left - to.left;
  const dy = sized ? from.top + from.height / 2 - to.top - to.height / 2 : from.top - to.top;
  const frames = { translate: [`${dx}px ${dy}px`, '0px 0px'] };
  if (sized) frames.scale = [scale, 1];
  if (sized || Math.abs(dx) + Math.abs(dy) > 0.5)
    el.animate(frames, { duration: 750, easing: SMOOTH });
};

export const glide = (elements, change) => {
  const before = elements.map(el => el.getBoundingClientRect());
  change();
  elements.forEach((el, i) => glideOne(el, before[i]));
};

export const slideBarIn = change => {
  const topBefore = songPanel.getBoundingClientRect().top;
  change();
  const dy = topBefore - songPanel.getBoundingClientRect().top;
  if (!songPanel.open) return;
  if (dy > 0.5)
    songPanel.animate(
      { translate: [`0 ${dy}px`, '0 0'] },
      { duration: 500, easing: 'cubic-bezier(.32,.72,0,1)' },
    );
  nowPlaying.animate(
    { opacity: [0, 1], translate: ['.6rem 0', '0 0'] },
    { duration: 450, easing: SMOOTH },
  );
};

export const changeCover = () => {
  if (reducedMotion) return;
  run(
    viewCover,
    { scale: [0.8, 1], rotate: ['8deg', '-2deg'], opacity: [0.2, 1] },
    { duration: 560, easing: 'cubic-bezier(.34,1.56,.64,1)' },
  );
  run(
    viewTitle,
    { opacity: [0, 1], translate: ['0 .5rem', '0 0'] },
    { duration: 420, easing: SMOOTH },
  );
};

export const bounceTrack = (trackButton, wholeItem) => {
  if (wholeItem)
    trackButton.parentElement.animate(
      [{ scale: '1' }, { scale: '1.05', offset: 0.3 }, { scale: '1' }],
      { duration: 700, easing: 'cubic-bezier(.3,0,.2,1)' },
    );
  trackButton
    .querySelector('i')
    .animate(
      [
        { scale: '1' },
        { scale: '.82', offset: 0.25 },
        { scale: '1.12', offset: 0.6 },
        { scale: '1' },
      ],
      { duration: 550, easing: 'ease-out' },
    );
};
