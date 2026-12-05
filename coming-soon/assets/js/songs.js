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
  scrubbing = null;

const playerBar = songPanel.querySelector('.spiller'),
  nowPlaying = playerBar.querySelector('.nu'),
  viewControls = songView.querySelector('.styr'),
  viewCover = songView.querySelector('.omslag'),
  viewTitle = songView.querySelector('h2'),
  playPauseButtons = [playerBar, viewControls].map(controls => controls.querySelector('.pp'));

const usesPlayerBar = () => compactLayout.matches && !wideLayout.matches;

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

const openView = trackButton => {
  fillView();
  openPanel(songView, trackButton);
};

const closeView = () => closePanel(songView, currentTrack);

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

const playTrack = trackButton => {
  if (trackButton === currentTrack && !songAudio.paused) return songAudio.pause();
  if (trackButton !== currentTrack) {
    track('sang');
    const item = trackButton.parentElement,
      cardLayout = !songPanel.matches(':modal');
    currentTrack = trackButton;
    songAudio.src = trackButton.dataset.src;
    nowPlaying.textContent = trackButton.querySelector('b').textContent;
    fillView();
    if (songView.open && !reducedMotion) {
      viewCover.animate(
        { scale: [0.8, 1], rotate: ['8deg', '-2deg'], opacity: [0.2, 1] },
        { duration: 560, easing: 'cubic-bezier(.34,1.56,.64,1)' },
      );
      viewTitle.animate(
        { opacity: [0, 1], translate: ['0 .5rem', '0 0'] },
        { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' },
      );
    }
    if (usesPlayerBar()) {
      const topBefore = songPanel.getBoundingClientRect().top;
      songPanel.classList.add('med-sang');
      for (const previousItem of songPanel.querySelectorAll('li.cur'))
        previousItem.classList.remove('cur');
      item.classList.add('cur');
      placeSeekBar();
      showTime();
      const dy = topBefore - songPanel.getBoundingClientRect().top;
      if (!reducedMotion && songPanel.open) {
        if (dy > 0.5)
          songPanel.animate(
            { translate: [`0 ${dy}px`, '0 0'] },
            { duration: 500, easing: 'cubic-bezier(.32,.72,0,1)' },
          );
        nowPlaying.animate(
          { opacity: [0, 1], translate: ['.6rem 0', '0 0'] },
          { duration: 450, easing: 'cubic-bezier(.22,1,.36,1)' },
        );
      }
    } else
      glide([...songPanel.querySelectorAll(cardLayout ? '.track > *' : 'li')], () => {
        songPanel.classList.add('med-sang');
        for (const previousItem of songPanel.querySelectorAll('li.cur'))
          previousItem.classList.remove('cur');
        item.classList.add('cur');
        placeSeekBar();
        showTime();
      });
    if (!reducedMotion && !usesPlayerBar()) {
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
      if (button !== currentTrack || songAudio.paused) playTrack(button);
      openView(button);
    }),
  );
  nowPlaying.addEventListener('click', e => {
    state.keyboardUsed = !e.detail;
    if (currentTrack) openView(currentTrack);
  });
  for (const controls of [playerBar, viewControls]) {
    controls
      .querySelector('.pp')
      .addEventListener('click', () => playTrack(currentTrack || trackButtons[0]));
    controls.querySelector('.naeste').addEventListener('click', nextTrack);
    controls.querySelector('.forr').addEventListener('click', previousTrack);
  }
  songView.addEventListener('click', e => {
    if (e.target === songView || e.target.closest('.shut')) closeView();
  });
  songView.addEventListener('cancel', e => {
    e.preventDefault();
    closeView();
  });
  compactLayout.addEventListener('change', placeSeekBar);
  wideLayout.addEventListener('change', () => {
    placeSeekBar();
    if (wideLayout.matches && songView.open) songView.close();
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
  songPanel.addEventListener('click', e => {
    if (e.target === songPanel || e.target.closest('.shut')) closePanel(songPanel, songButton);
  });
  songPanel.addEventListener('cancel', e => {
    e.preventDefault();
    closePanel(songPanel, songButton);
  });
}
