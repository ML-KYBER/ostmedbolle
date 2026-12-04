import { songAudio, songButton, songPanel, trackButtons } from './dom.js';
import { compactLayout, reducedMotion, wideLayout } from './config.js';
import { clamp } from './utils.js';
import { stopDiscoMusic } from './disco.js';
import { state } from './state.js';
import { closePanel, openPanel, showPanel } from './menus.js';
import { track } from './consent.js';

const seekBar = document.createElement('div'),
  timeLabels = document.createElement('div');

let currentTrack = null,
  scrubbing = null;

const playerBar = songPanel.querySelector('.spiller'),
  nowPlaying = playerBar.querySelector('.nu'),
  playPauseButton = playerBar.querySelector('.pp');

const usesPlayerBar = () => compactLayout.matches && !wideLayout.matches;

const placeSeekBar = () => {
  if (currentTrack)
    (usesPlayerBar() ? playerBar : currentTrack.parentElement).append(seekBar, timeLabels);
};

const formatTime = seconds =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const showTime = () => {
  const duration = songAudio.duration || 0,
    current = Math.min(duration, scrubbing ? scrubbing.t : songAudio.currentTime || 0);
  seekBar.style.setProperty('--t', duration ? current / duration : 0);
  timeLabels.firstChild.textContent = formatTime(current);
  timeLabels.lastChild.textContent = duration ? `−${formatTime(duration - current)}` : '';
  seekBar.setAttribute('aria-valuemax', String(Math.round(duration)));
  seekBar.setAttribute('aria-valuenow', String(Math.round(current)));
  seekBar.setAttribute('aria-valuetext', `${formatTime(current)} af ${formatTime(duration)}`);
};

const seekTimeAt = e => {
  const rect = seekBar.getBoundingClientRect();
  return clamp((e.clientX - rect.left) / rect.width, 0, 1) * songAudio.duration;
};

const endScrub = (e, commit) => {
  if (!scrubbing || scrubbing.id !== e.pointerId) return;
  if (commit) songAudio.currentTime = scrubbing.t;
  scrubbing = null;
  seekBar.classList.remove('drag');
  showTime();
};

const markPlaying = () => {
  songButton.classList.toggle('on', !songAudio.paused);
  playPauseButton.setAttribute('aria-pressed', String(!songAudio.paused));
  trackButtons.forEach(button =>
    button.setAttribute('aria-pressed', String(button === currentTrack && !songAudio.paused)),
  );
};

const glide = (elements, change) => {
  const before = reducedMotion ? [] : elements.map(el => el.getBoundingClientRect());
  change();
  if (reducedMotion) return;
  elements.forEach((el, i) => {
    const from = before[i],
      to = el.getBoundingClientRect(),
      dx = from.left - to.left,
      dy = from.top - to.top;
    if (!to.width) return;
    if (!from.width)
      return void el.animate(
        { opacity: [0, 1], translate: ['0 .4rem', '0 0'] },
        { duration: 450, delay: 250, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' },
      );
    if (Math.abs(dx) + Math.abs(dy) > 0.5)
      el.animate(
        { translate: [`${dx}px ${dy}px`, '0px 0px'] },
        { duration: 750, easing: 'cubic-bezier(.22,1,.36,1)' },
      );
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
      seekBar.animate(
        {
          opacity: [0, 1],
          clipPath: ['inset(-12px 100% -12px -12px)', 'inset(-12px -12px -12px -12px)'],
        },
        { duration: 750, delay: 180, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'backwards' },
      );
      timeLabels.animate(
        { opacity: [0, 1], translate: ['0 .5rem', '0 0'] },
        { duration: 500, delay: 450, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' },
      );
    }
  }
  songAudio.play().catch(markPlaying);
};

let resumeAfterPirate = false;

export function setupSongs() {
  seekBar.className = 'seek';
  seekBar.tabIndex = 0;
  seekBar.setAttribute('role', 'slider');
  seekBar.setAttribute('aria-label', 'Spol i sangen');
  seekBar.setAttribute('aria-valuemin', '0');
  seekBar.append(document.createElement('i'));
  timeLabels.className = 'times';
  timeLabels.setAttribute('aria-hidden', 'true');
  timeLabels.append(document.createElement('span'), document.createElement('span'));
  seekBar.addEventListener('pointerdown', e => {
    if (!songAudio.duration) return;
    e.preventDefault();
    try {
      seekBar.setPointerCapture(e.pointerId);
    } catch (err) {}
    scrubbing = { id: e.pointerId, t: seekTimeAt(e) };
    seekBar.classList.add('drag');
    showTime();
  });
  seekBar.addEventListener('pointermove', e => {
    if (scrubbing && scrubbing.id === e.pointerId) {
      scrubbing.t = seekTimeAt(e);
      showTime();
    }
  });
  seekBar.addEventListener('pointerup', e => endScrub(e, true));
  seekBar.addEventListener('pointercancel', e => endScrub(e, false));
  seekBar.addEventListener('keydown', e => {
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
  });
  trackButtons.forEach(t => t.addEventListener('click', () => playTrack(t)));
  playPauseButton.addEventListener('click', () => playTrack(currentTrack || trackButtons[0]));
  playerBar
    .querySelector('.naeste')
    .addEventListener('click', () =>
      playTrack(trackButtons[(trackButtons.indexOf(currentTrack) + 1) % trackButtons.length]),
    );
  playerBar.querySelector('.forr').addEventListener('click', () => {
    const i = trackButtons.indexOf(currentTrack);
    if (songAudio.currentTime > 3 || i < 1) {
      songAudio.currentTime = 0;
      showTime();
    } else playTrack(trackButtons[i - 1]);
  });
  compactLayout.addEventListener('change', placeSeekBar);
  wideLayout.addEventListener('change', placeSeekBar);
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
