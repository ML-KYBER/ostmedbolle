import { songAudio, songButton, songPanel, songView, trackButtons } from '../core/dom.js';
import { compactLayout, reducedMotion, wideLayout } from '../core/config.js';
import { stopDiscoMusic } from '../disco/disco.js';
import { state } from '../core/state.js';
import { closePanel, openPanel, showPanel } from './menus.js';
import { track } from '../privacy/consent.js';
import {
  animateToList,
  animateToSong,
  bounceTrack,
  changeCover,
  glide,
  measureList,
  measureSong,
  settle,
  slideBarIn,
} from './song-motion.js';
import {
  nowPlaying,
  onSongPage,
  player,
  playerBar,
  songCard,
  usesPlayerBar,
  viewControls,
  viewTitle,
} from './song-parts.js';
import { placeSeekBar, setupSeek, showTime } from './song-seek.js';

const playPauseButtons = [playerBar, viewControls].map(controls => controls.querySelector('.pp'));

const markPlaying = () => {
  const playing = !songAudio.paused;
  songButton.classList.toggle('on', playing);
  playPauseButtons.forEach(button => button.setAttribute('aria-pressed', String(playing)));
  trackButtons.forEach(button =>
    button.setAttribute('aria-pressed', String(button === player.track && playing)),
  );
};

const markCurrent = () => {
  songPanel.classList.add('med-sang');
  for (const item of songPanel.querySelectorAll('li.cur')) item.classList.remove('cur');
  player.track.parentElement.classList.add('cur');
  placeSeekBar();
  showTime();
};

const chooseTrack = (trackButton, quiet) => {
  track('sang');
  const inTown = !songPanel.matches(':modal');
  player.track = trackButton;
  songAudio.src = trackButton.dataset.src;
  nowPlaying.textContent = trackButton.querySelector('b').textContent;
  songView.dataset.nr = String(trackButtons.indexOf(trackButton) + 1);
  viewTitle.textContent = nowPlaying.textContent;
  if (onSongPage()) changeCover();
  if (reducedMotion || quiet || onSongPage()) markCurrent();
  else if (usesPlayerBar()) slideBarIn(markCurrent);
  else {
    glide([...songPanel.querySelectorAll(inTown ? '.track > *' : 'li')], markCurrent);
    bounceTrack(trackButton, inTown);
  }
};

const playTrack = (trackButton, quiet) => {
  if (trackButton === player.track && !songAudio.paused) return songAudio.pause();
  if (trackButton !== player.track) chooseTrack(trackButton, quiet);
  songAudio.play().catch(markPlaying);
};

const nextTrack = () =>
  playTrack(trackButtons[(trackButtons.indexOf(player.track) + 1) % trackButtons.length]);

const previousTrack = () => {
  const i = trackButtons.indexOf(player.track);
  if (songAudio.currentTime > 3 || i < 1) {
    songAudio.currentTime = 0;
    showTime();
  } else playTrack(trackButtons[i - 1]);
};

const moveFocus = target => {
  if (state.keyboardUsed) target.focus({ preventScroll: true });
  else if (songPanel.contains(document.activeElement)) document.activeElement.blur();
};

const openSong = (trackButton, titleSource) => {
  if (onSongPage()) return;
  const before = measureList(trackButton, titleSource);
  settle();
  if (trackButton !== player.track || songAudio.paused) playTrack(trackButton, true);
  songCard.scrollTop = 0;
  songPanel.classList.add('paa-sang');
  moveFocus(viewControls.querySelector('.pp'));
  if (!reducedMotion) animateToSong(before);
};

const closeSong = () => {
  if (!onSongPage()) return;
  const before = measureSong();
  settle();
  songPanel.classList.remove('paa-sang');
  if (!player.track) return;
  moveFocus(player.track);
  if (!reducedMotion) animateToList(player.track, before);
};

const setupControls = () => {
  trackButtons.forEach(button =>
    button.addEventListener('click', e => {
      if (!songPanel.matches(':modal')) return playTrack(button);
      state.keyboardUsed = !e.detail;
      openSong(button, button.querySelector('b'));
    }),
  );
  nowPlaying.addEventListener('click', e => {
    state.keyboardUsed = !e.detail;
    if (player.track) openSong(player.track, nowPlaying);
  });
  for (const controls of [playerBar, viewControls]) {
    controls
      .querySelector('.pp')
      .addEventListener('click', () => playTrack(player.track || trackButtons[0]));
    controls.querySelector('.naeste').addEventListener('click', nextTrack);
    controls.querySelector('.forr').addEventListener('click', previousTrack);
  }
};

const setupLayoutChanges = () => {
  compactLayout.addEventListener('change', placeSeekBar);
  wideLayout.addEventListener('change', () => {
    placeSeekBar();
    if (!wideLayout.matches) return;
    settle();
    songPanel.classList.remove('paa-sang');
  });
};

const setupAudio = () => {
  songAudio.addEventListener('play', markPlaying);
  songAudio.addEventListener('play', stopDiscoMusic);
  songAudio.addEventListener('pause', markPlaying);
  songAudio.addEventListener('timeupdate', showTime);
  songAudio.addEventListener('durationchange', showTime);
  songAudio.addEventListener('ended', () => {
    const next = trackButtons[trackButtons.indexOf(player.track) + 1];
    if (next) playTrack(next);
  });
  let resumeAfterPirate = false;
  document.addEventListener('pirat', e => {
    if (e.detail) {
      resumeAfterPirate = !songAudio.paused;
      songAudio.pause();
    } else if (resumeAfterPirate) {
      resumeAfterPirate = false;
      songAudio.play().catch(markPlaying);
    }
  });
};

const setupPanel = () => {
  let swipe = null;
  let swiped = false;
  songView.addEventListener('pointerdown', e => {
    swipe = e.target.closest('.seek') ? null : { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  songPanel.addEventListener('pointerup', e => {
    if (!swipe || swipe.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    if (dx < 60 || dx < Math.abs(dy) * 1.5) return;
    swiped = true;
    state.keyboardUsed = false;
    closeSong();
  });
  songPanel.addEventListener('pointercancel', () => (swipe = null));
  songPanel.addEventListener('pointerdown', () => (swiped = false));
  songPanel.addEventListener('click', e => {
    if (swiped) {
      swiped = false;
      return;
    }
    if (e.target.closest('.tilbage')) {
      state.keyboardUsed = !e.detail;
      closeSong();
    } else if (e.target === songPanel || e.target.closest('.shut'))
      closePanel(songPanel, songButton);
  });
  songPanel.addEventListener('cancel', e => {
    e.preventDefault();
    if (onSongPage()) closeSong();
    else closePanel(songPanel, songButton);
  });
  songPanel.addEventListener('close', () => {
    settle();
    songPanel.classList.remove('paa-sang');
  });
};

export function setupSongs() {
  setupSeek();
  setupControls();
  setupLayoutChanges();
  setupAudio();
  setupPanel();
  songButton.addEventListener('click', e => {
    state.keyboardUsed = !e.detail;
    if (state.inlinePanel === songPanel) showPanel(null);
    else openPanel(songPanel, songButton);
  });
}
