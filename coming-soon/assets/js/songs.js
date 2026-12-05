import { songAudio, songButton, songPanel, songView, trackButtons } from './dom.js';
import { compactLayout, reducedMotion, wideLayout } from './config.js';
import { clamp } from './utils.js';
import { stopDiscoMusic } from './disco.js';
import { state } from './state.js';
import { closePanel, openPanel, showPanel } from './menus.js';
import { track } from './consent.js';

const createSeek = () => {
  const bar = document.createElement('div'),
    labels = document.createElement('div');
  bar.className = 'seek';
  bar.tabIndex = 0;
  bar.setAttribute('role', 'slider');
  bar.setAttribute('aria-label', 'Spol i sangen');
  bar.setAttribute('aria-valuemin', '0');
  bar.append(document.createElement('i'));
  labels.className = 'times';
  labels.setAttribute('aria-hidden', 'true');
  labels.append(document.createElement('span'), document.createElement('span'));
  return { bar, labels };
};

const seeks = [createSeek(), createSeek()],
  [listSeek, viewSeek] = seeks;

let currentTrack = null,
  scrubbing = null,
  swipe = null,
  swiped = false,
  moves = [];

const playerBar = songPanel.querySelector('.spiller'),
  nowPlaying = playerBar.querySelector('.nu'),
  songCard = songPanel.querySelector('.card'),
  listHeading = songPanel.querySelector('#plist-h'),
  songList = songPanel.querySelector('ol'),
  backButton = songPanel.querySelector('.tilbage'),
  viewControls = songView.querySelector('.styr'),
  viewCover = songView.querySelector('.omslag'),
  viewTitle = songView.querySelector('h2'),
  playPauseButtons = [playerBar, viewControls].map(controls => controls.querySelector('.pp'));

const usesPlayerBar = () => compactLayout.matches && !wideLayout.matches;

const onSongPage = () => songPanel.classList.contains('paa-sang');

const placeSeekBar = () => {
  if (currentTrack)
    (usesPlayerBar() ? playerBar : currentTrack.parentElement).append(
      listSeek.bar,
      listSeek.labels,
    );
};

const formatTime = seconds =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const showTime = () => {
  const duration = songAudio.duration || 0,
    current = Math.min(duration, scrubbing ? scrubbing.t : songAudio.currentTime || 0);
  for (const { bar, labels } of seeks) {
    bar.style.setProperty('--t', duration ? current / duration : 0);
    labels.firstChild.textContent = formatTime(current);
    labels.lastChild.textContent = duration ? `−${formatTime(duration - current)}` : '';
    bar.setAttribute('aria-valuemax', String(Math.round(duration)));
    bar.setAttribute('aria-valuenow', String(Math.round(current)));
    bar.setAttribute('aria-valuetext', `${formatTime(current)} af ${formatTime(duration)}`);
  }
};

const seekTimeAt = (e, bar) => {
  const rect = bar.getBoundingClientRect();
  return clamp((e.clientX - rect.left) / rect.width, 0, 1) * songAudio.duration;
};

const endScrub = (e, commit) => {
  if (!scrubbing || scrubbing.id !== e.pointerId) return;
  if (commit) songAudio.currentTime = scrubbing.t;
  scrubbing.bar.classList.remove('drag');
  scrubbing = null;
  showTime();
};

const seekByKey = e => {
  const step = {
    ArrowLeft: -5,
    ArrowDown: -5,
    ArrowRight: 5,
    ArrowUp: 5,
    PageDown: -15,
    PageUp: 15,
  }[e.key];
  if (!songAudio.duration || (step === undefined && e.key !== 'Home' && e.key !== 'End')) return;
  e.preventDefault();
  songAudio.currentTime =
    e.key === 'Home'
      ? 0
      : e.key === 'End'
        ? songAudio.duration - 0.5
        : clamp(songAudio.currentTime + step, 0, songAudio.duration - 0.25);
  showTime();
};

const markPlaying = () => {
  const playing = !songAudio.paused;
  songButton.classList.toggle('on', playing);
  playPauseButtons.forEach(button => button.setAttribute('aria-pressed', String(playing)));
  trackButtons.forEach(button =>
    button.setAttribute('aria-pressed', String(button === currentTrack && playing)),
  );
};

const fillView = () => {
  songView.dataset.nr = String(trackButtons.indexOf(currentTrack) + 1);
  viewTitle.textContent = nowPlaying.textContent;
};

const smooth = 'cubic-bezier(.22,1,.36,1)';

const run = (el, frames, options) => {
  const move = el.animate(frames, options);
  moves.push(move);
  move.onfinish = () => (moves = moves.filter(other => other !== move));
  return move;
};

const settle = () => {
  moves.forEach(move => move.cancel());
  moves = [];
};

const textBox = el => {
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect();
};

const shift = (from, to) => {
  const tilt = new DOMMatrix(getComputedStyle(songCard).transform),
    a = Math.atan2(-tilt.b, tilt.a),
    dx = from.left + from.width / 2 - to.left - to.width / 2,
    dy = from.top + from.height / 2 - to.top - to.height / 2;
  return `${dx * Math.cos(a) - dy * Math.sin(a)}px ${dx * Math.sin(a) + dy * Math.cos(a)}px`;
};

const openSong = (trackButton, titleSource) => {
  if (onSongPage()) return;
  const thumb = trackButton.querySelector('i'),
    thumbBox = thumb.getBoundingClientRect(),
    titleBox = textBox(titleSource),
    heightBefore = songCard.offsetHeight,
    barShown = songPanel.classList.contains('med-sang');
  settle();
  if (trackButton !== currentTrack || songAudio.paused) playTrack(trackButton, true);
  songCard.scrollTop = 0;
  songPanel.classList.add('paa-sang');
  if (state.keyboardUsed) viewControls.querySelector('.pp').focus({ preventScroll: true });
  else if (songPanel.contains(document.activeElement)) document.activeElement.blur();
  if (reducedMotion) return;
  const heightAfter = songCard.offsetHeight,
    ride = { duration: 650, easing: smooth };
  if (Math.abs(heightAfter - heightBefore) > 0.5) {
    const unpin = () => {
      songView.style.removeProperty('height');
      songView.style.removeProperty('bottom');
    };
    songView.style.height = `${songCard.clientHeight}px`;
    songView.style.bottom = 'auto';
    run(songCard, { height: [`${heightBefore}px`, `${heightAfter}px`] }, ride).finished.then(
      unpin,
      unpin,
    );
  }
  const coverBox = viewCover.getBoundingClientRect(),
    viewTitleBox = textBox(viewTitle);
  run(
    viewCover,
    {
      translate: [shift(thumbBox, coverBox), '0px 0px'],
      scale: [thumb.offsetWidth / viewCover.offsetWidth, 1],
      rotate: ['2deg', '0deg'],
    },
    { ...ride, composite: 'add' },
  );
  run(
    viewTitle,
    {
      translate: [shift(titleBox, viewTitleBox), '0px 0px'],
      scale: [titleBox.width / viewTitleBox.width, 1],
    },
    ride,
  );
  for (const part of barShown ? [listHeading, songList, playerBar] : [listHeading, songList])
    run(
      part,
      { opacity: [1, 0], visibility: ['visible', 'visible'] },
      { duration: 220, easing: 'ease-out' },
    );
  for (const part of [thumb, titleSource]) run(part, { opacity: [0, 0] }, 220);
  [viewSeek.bar, viewSeek.labels, viewControls].forEach((part, i) =>
    run(
      part,
      { opacity: [0, 1], translate: ['0 .6rem', '0 0'] },
      { duration: 450, delay: 220 + i * 70, easing: smooth, fill: 'backwards' },
    ),
  );
  run(
    backButton,
    { opacity: [0, 1], scale: [0.4, 1], rotate: ['-60deg', '0deg'] },
    { duration: 550, delay: 260, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' },
  );
};

const closeSong = () => {
  if (!onSongPage()) return;
  const coverFrom = viewCover.getBoundingClientRect(),
    titleFrom = textBox(viewTitle);
  settle();
  songPanel.classList.remove('paa-sang');
  if (!currentTrack) return;
  if (state.keyboardUsed) currentTrack.focus({ preventScroll: true });
  else if (songPanel.contains(document.activeElement)) document.activeElement.blur();
  if (reducedMotion) return;
  const thumb = currentTrack.querySelector('i'),
    title = currentTrack.querySelector('b'),
    coverBox = viewCover.getBoundingClientRect(),
    viewTitleBox = textBox(viewTitle),
    thumbBox = thumb.getBoundingClientRect(),
    titleBox = textBox(title),
    ride = { duration: 560, easing: smooth };
  run(songView, { visibility: ['visible', 'visible'] }, ride.duration);
  run(
    viewCover,
    {
      translate: [shift(coverFrom, coverBox), shift(thumbBox, coverBox)],
      scale: [coverFrom.width / coverBox.width, thumb.offsetWidth / viewCover.offsetWidth],
      rotate: ['0deg', '2deg'],
    },
    { ...ride, composite: 'add' },
  );
  run(
    viewTitle,
    {
      translate: [shift(titleFrom, viewTitleBox), shift(titleBox, viewTitleBox)],
      scale: [titleFrom.width / viewTitleBox.width, titleBox.width / viewTitleBox.width],
    },
    ride,
  );
  for (const part of [viewCover, viewTitle])
    run(part, { opacity: [1, 1, 0], offset: [0, 0.7, 1] }, ride.duration);
  for (const part of [thumb, title])
    run(part, { opacity: [0, 0, 1], offset: [0, 0.7, 1] }, ride.duration);
  for (const part of [viewSeek.bar, viewSeek.labels, viewControls])
    run(part, { opacity: [1, 0, 0], offset: [0, 0.3, 1] }, ride.duration);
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
      { duration: 450, delay: 140 + i * 60, easing: smooth, fill: 'backwards' },
    ),
  );
};

const glide = (elements, change) => {
  const before = reducedMotion ? [] : elements.map(el => el.getBoundingClientRect());
  change();
  if (reducedMotion) return;
  elements.forEach((el, i) => {
    const from = before[i],
      to = el.getBoundingClientRect();
    if (!to.width) return;
    if (!from.width)
      return void el.animate(
        { opacity: [0, 1], translate: ['0 .4rem', '0 0'] },
        { duration: 450, delay: 250, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' },
      );
    const scale = from.width / to.width,
      sized = Math.abs(scale - 1) > 0.02,
      dx = sized ? from.left + from.width / 2 - to.left - to.width / 2 : from.left - to.left,
      dy = sized ? from.top + from.height / 2 - to.top - to.height / 2 : from.top - to.top,
      frames = { translate: [`${dx}px ${dy}px`, '0px 0px'] };
    if (sized) frames.scale = [scale, 1];
    if (sized || Math.abs(dx) + Math.abs(dy) > 0.5)
      el.animate(frames, { duration: 750, easing: 'cubic-bezier(.22,1,.36,1)' });
  });
};

const playTrack = (trackButton, quiet) => {
  if (trackButton === currentTrack && !songAudio.paused) return songAudio.pause();
  if (trackButton !== currentTrack) {
    track('sang');
    const item = trackButton.parentElement,
      cardLayout = !songPanel.matches(':modal'),
      animate = !reducedMotion && !quiet && !onSongPage(),
      mark = () => {
        songPanel.classList.add('med-sang');
        for (const previousItem of songPanel.querySelectorAll('li.cur'))
          previousItem.classList.remove('cur');
        item.classList.add('cur');
        placeSeekBar();
        showTime();
      };
    currentTrack = trackButton;
    songAudio.src = trackButton.dataset.src;
    nowPlaying.textContent = trackButton.querySelector('b').textContent;
    fillView();
    if (onSongPage() && !reducedMotion) {
      run(
        viewCover,
        { scale: [0.8, 1], rotate: ['8deg', '-2deg'], opacity: [0.2, 1] },
        { duration: 560, easing: 'cubic-bezier(.34,1.56,.64,1)' },
      );
      run(
        viewTitle,
        { opacity: [0, 1], translate: ['0 .5rem', '0 0'] },
        { duration: 420, easing: smooth },
      );
    }
    if (!animate) mark();
    else if (usesPlayerBar()) {
      const topBefore = songPanel.getBoundingClientRect().top;
      mark();
      const dy = topBefore - songPanel.getBoundingClientRect().top;
      if (songPanel.open) {
        if (dy > 0.5)
          songPanel.animate(
            { translate: [`0 ${dy}px`, '0 0'] },
            { duration: 500, easing: 'cubic-bezier(.32,.72,0,1)' },
          );
        nowPlaying.animate(
          { opacity: [0, 1], translate: ['.6rem 0', '0 0'] },
          { duration: 450, easing: smooth },
        );
      }
    } else glide([...songPanel.querySelectorAll(cardLayout ? '.track > *' : 'li')], mark);
    if (animate && !usesPlayerBar()) {
      if (cardLayout)
        item.animate([{ scale: '1' }, { scale: '1.05', offset: 0.3 }, { scale: '1' }], {
          duration: 700,
          easing: 'cubic-bezier(.3,0,.2,1)',
        });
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
      listSeek.bar.animate(
        {
          opacity: [0, 1],
          clipPath: ['inset(-12px 100% -12px -12px)', 'inset(-12px -12px -12px -12px)'],
        },
        { duration: 750, delay: 180, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'backwards' },
      );
      listSeek.labels.animate(
        { opacity: [0, 1], translate: ['0 .5rem', '0 0'] },
        { duration: 500, delay: 450, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' },
      );
    }
  }
  songAudio.play().catch(markPlaying);
};

const nextTrack = () =>
  playTrack(trackButtons[(trackButtons.indexOf(currentTrack) + 1) % trackButtons.length]);

const previousTrack = () => {
  const i = trackButtons.indexOf(currentTrack);
  if (songAudio.currentTime > 3 || i < 1) {
    songAudio.currentTime = 0;
    showTime();
  } else playTrack(trackButtons[i - 1]);
};

let resumeAfterPirate = false;

export function setupSongs() {
  viewControls.before(viewSeek.bar, viewSeek.labels);
  for (const { bar } of seeks) {
    bar.addEventListener('pointerdown', e => {
      if (!songAudio.duration) return;
      e.preventDefault();
      try {
        bar.setPointerCapture(e.pointerId);
      } catch (err) {}
      scrubbing = { id: e.pointerId, t: seekTimeAt(e, bar), bar };
      bar.classList.add('drag');
      showTime();
    });
    bar.addEventListener('pointermove', e => {
      if (scrubbing && scrubbing.id === e.pointerId) {
        scrubbing.t = seekTimeAt(e, bar);
        showTime();
      }
    });
    bar.addEventListener('pointerup', e => endScrub(e, true));
    bar.addEventListener('pointercancel', e => endScrub(e, false));
    bar.addEventListener('keydown', seekByKey);
  }
  trackButtons.forEach(button =>
    button.addEventListener('click', e => {
      if (!songPanel.matches(':modal')) return playTrack(button);
      state.keyboardUsed = !e.detail;
      openSong(button, button.querySelector('b'));
    }),
  );
  nowPlaying.addEventListener('click', e => {
    state.keyboardUsed = !e.detail;
    if (currentTrack) openSong(currentTrack, nowPlaying);
  });
  for (const controls of [playerBar, viewControls]) {
    controls
      .querySelector('.pp')
      .addEventListener('click', () => playTrack(currentTrack || trackButtons[0]));
    controls.querySelector('.naeste').addEventListener('click', nextTrack);
    controls.querySelector('.forr').addEventListener('click', previousTrack);
  }
  songView.addEventListener('pointerdown', e => {
    swipe = e.target.closest('.seek') ? null : { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  songPanel.addEventListener('pointerup', e => {
    if (!swipe || swipe.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x,
      dy = e.clientY - swipe.y;
    swipe = null;
    if (dx < 60 || dx < Math.abs(dy) * 1.5) return;
    swiped = true;
    state.keyboardUsed = false;
    closeSong();
  });
  songPanel.addEventListener('pointercancel', () => (swipe = null));
  compactLayout.addEventListener('change', placeSeekBar);
  wideLayout.addEventListener('change', () => {
    placeSeekBar();
    if (wideLayout.matches) {
      settle();
      songPanel.classList.remove('paa-sang');
    }
  });
  songAudio.addEventListener('play', markPlaying);
  songAudio.addEventListener('play', stopDiscoMusic);
  songAudio.addEventListener('pause', markPlaying);
  songAudio.addEventListener('timeupdate', showTime);
  songAudio.addEventListener('durationchange', showTime);
  songAudio.addEventListener('ended', () => {
    const next = trackButtons[trackButtons.indexOf(currentTrack) + 1];
    if (next) playTrack(next);
  });
  document.addEventListener('pirat', e => {
    if (e.detail) {
      resumeAfterPirate = !songAudio.paused;
      songAudio.pause();
    } else if (resumeAfterPirate) {
      resumeAfterPirate = false;
      songAudio.play().catch(markPlaying);
    }
  });
  songButton.addEventListener('click', e =>
    ((state.keyboardUsed = !e.detail), state.inlinePanel === songPanel)
      ? showPanel(null)
      : openPanel(songPanel, songButton),
  );
  songPanel.addEventListener('pointerdown', () => (swiped = false));
  songPanel.addEventListener('click', e => {
    if (swiped) return void (swiped = false);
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
}
