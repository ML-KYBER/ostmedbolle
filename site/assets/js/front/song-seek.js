import { songAudio } from '../core/dom.js';
import { clamp } from '../core/numbers.js';
import { player, playerBar, usesPlayerBar, viewControls } from './song-parts.js';

const KEY_STEPS = {
  ArrowLeft: -5,
  ArrowDown: -5,
  ArrowRight: 5,
  ArrowUp: 5,
  PageDown: -15,
  PageUp: 15,
};

let scrubbing = null;

const createSeek = () => {
  const bar = document.createElement('div');
  const labels = document.createElement('div');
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

const listSeek = createSeek();

export const viewSeek = createSeek();

const seeks = [listSeek, viewSeek];

export const placeSeekBar = () => {
  if (!player.track) return;
  const parts = [listSeek.bar, listSeek.labels];
  if (usesPlayerBar()) playerBar.append(...parts);
  else parts.forEach(part => part.remove());
};

const formatTime = seconds =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export const showTime = () => {
  const duration = songAudio.duration || 0;
  const current = Math.min(duration, scrubbing ? scrubbing.t : songAudio.currentTime || 0);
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

const startScrub = (e, bar) => {
  if (!songAudio.duration) return;
  e.preventDefault();
  try {
    bar.setPointerCapture(e.pointerId);
  } catch {}
  scrubbing = { id: e.pointerId, t: seekTimeAt(e, bar), bar };
  bar.classList.add('drag');
  showTime();
};

const moveScrub = (e, bar) => {
  if (!scrubbing || scrubbing.id !== e.pointerId) return;
  scrubbing.t = seekTimeAt(e, bar);
  showTime();
};

const endScrub = (e, commit) => {
  if (!scrubbing || scrubbing.id !== e.pointerId) return;
  if (commit) songAudio.currentTime = scrubbing.t;
  scrubbing.bar.classList.remove('drag');
  scrubbing = null;
  showTime();
};

const timeForKey = key => {
  if (key === 'Home') return 0;
  if (key === 'End') return songAudio.duration - 0.5;
  return clamp(songAudio.currentTime + KEY_STEPS[key], 0, songAudio.duration - 0.25);
};

const seekByKey = e => {
  const known = e.key in KEY_STEPS || e.key === 'Home' || e.key === 'End';
  if (!songAudio.duration || !known) return;
  e.preventDefault();
  songAudio.currentTime = timeForKey(e.key);
  showTime();
};

export function setupSeek() {
  viewControls.before(viewSeek.bar, viewSeek.labels);
  for (const { bar } of seeks) {
    bar.addEventListener('pointerdown', e => startScrub(e, bar));
    bar.addEventListener('pointermove', e => moveScrub(e, bar));
    bar.addEventListener('pointerup', e => endScrub(e, true));
    bar.addEventListener('pointercancel', e => endScrub(e, false));
    bar.addEventListener('keydown', seekByKey);
  }
}
