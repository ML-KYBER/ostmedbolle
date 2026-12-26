const FADE_MS = 1400;
const SEEK_SHOWN_MS = 650;
const LONGEST_MS = 60000;

const formatTime = seconds => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

const setInert = (parts, on) => {
  for (const part of parts) part.inert = on;
};

const announce = playing =>
  document.dispatchEvent(new CustomEvent('pirate:playing', { detail: playing }));

const createDisplay = (layer, video) => {
  const osd = layer.querySelector('.pirat-osd');
  const modeLabel = layer.querySelector('.pirat-mode');
  const progressFill = layer.querySelector('.pirat-bar i');
  const timeLabel = layer.querySelector('.pirat-tid');
  const modeText = (seeking, direction) => {
    if (!seeking) return '▶ PLAYING';
    return direction > 0 ? '▶▶ FF' : '◀◀ REW';
  };
  return {
    update: (seeking, direction) => {
      const { duration, currentTime } = video;
      modeLabel.textContent = modeText(seeking, direction);
      modeLabel.classList.toggle('blink', !seeking);
      if (!duration) return;
      progressFill.style.width = `${Math.min(1, currentTime / duration) * 100}%`;
      timeLabel.textContent = `${formatTime(currentTime)}  -${formatTime(duration - currentTime)}`;
      osd.classList.toggle('vaek', currentTime > duration - 2);
    },
    clear: () => {
      progressFill.style.width = '0%';
      timeLabel.textContent = '0:00  -0:00';
    },
    show: () => osd.classList.remove('vaek'),
  };
};

const fadeVolume = video => {
  const startTime = performance.now();
  const step = () => {
    const progress = (performance.now() - startTime) / FADE_MS;
    video.volume = Math.max(0, 1 - progress);
    if (progress < 1) requestAnimationFrame(step);
  };
  step();
};

const listenForSeeking = (isActive, seekBy) => {
  let touchY = null;
  addEventListener(
    'wheel',
    event => {
      if (!isActive()) return;
      event.preventDefault();
      seekBy(event.deltaY);
    },
    { passive: false },
  );
  addEventListener(
    'touchstart',
    event => {
      touchY = isActive() ? event.touches[0].clientY : null;
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    event => {
      if (!isActive() || touchY === null) return;
      event.preventDefault();
      const y = event.touches[0].clientY;
      seekBy((touchY - y) * 3);
      touchY = y;
    },
    { passive: false },
  );
};

export function setupPirateVideo() {
  const startButton = document.querySelector('.pirat-ind');
  const layer = document.querySelector('.pirat');
  const video = layer.querySelector('video');
  const muteButton = layer.querySelector('.pirat-lyd');
  const background = [...document.querySelectorAll('main, footer')];
  const display = createDisplay(layer, video);
  const show = { active: false, furthest: 0, seekingUntil: 0, direction: 0 };
  let guardTimer = 0;
  let byKeyboard = false;

  const updateDisplay = () => display.update(performance.now() < show.seekingUntil, show.direction);

  const warmUp = () => {
    if (video.preload === 'auto') return;
    video.preload = 'auto';
    video.load();
  };

  const clearLayer = () => {
    layer.hidden = true;
    layer.classList.remove('ind', 'ud', 'lys');
    display.show();
  };

  const returnToTown = () => {
    video.pause();
    announce(false);
    setInert(background, false);
    if (byKeyboard) startButton.focus({ preventScroll: true });
    layer.classList.add('lys');
    setTimeout(clearLayer, 1850);
  };

  const finish = () => {
    if (!show.active) return;
    show.active = false;
    clearTimeout(guardTimer);
    fadeVolume(video);
    if (!byKeyboard && layer.contains(document.activeElement)) document.activeElement.blur();
    layer.classList.add('ud');
    setTimeout(returnToTown, 1500);
  };

  const start = event => {
    if (show.active || !layer.hidden) return;
    byKeyboard = event.detail === 0;
    Object.assign(show, { active: true, furthest: 0, seekingUntil: 0 });
    warmUp();
    announce(true);
    layer.hidden = false;
    try {
      video.currentTime = 0;
    } catch {}
    video.volume = 1;
    display.clear();
    updateDisplay();
    setInert(background, true);
    muteButton.focus({ preventScroll: true });
    requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('ind')));
    video.play()?.catch(finish);
    guardTimer = setTimeout(finish, LONGEST_MS);
  };

  const seekBy = delta => {
    if (!show.active || !video.duration || !delta) return;
    show.direction = delta > 0 ? 1 : -1;
    const step = Math.min(Math.abs(delta) * 0.004, 0.55) * (delta > 0 ? 1 : 1.35);
    const time = Math.max(
      Math.max(0, show.furthest - 6),
      Math.min(video.currentTime + show.direction * step, video.duration - 0.05),
    );
    video.currentTime = time;
    show.furthest = Math.max(show.furthest, time);
    show.seekingUntil = performance.now() + SEEK_SHOWN_MS;
    updateDisplay();
  };

  const onKey = event => {
    if (!show.active) return;
    const pressesMute = event.target === muteButton && ['Enter', ' '].includes(event.key);
    if (event.key === 'Escape') finish();
    else if (event.key === 'Tab' || pressesMute) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  video.addEventListener('timeupdate', () => {
    if (!show.active) return;
    show.furthest = Math.max(show.furthest, video.currentTime);
    updateDisplay();
    if (video.duration && video.currentTime >= video.duration - 1.5) finish();
  });
  video.addEventListener('ended', finish);
  listenForSeeking(() => show.active, seekBy);
  addEventListener('keydown', onKey, true);
  muteButton.addEventListener('click', () => {
    video.muted = !video.muted;
    muteButton.classList.toggle('fra', video.muted);
    muteButton.setAttribute('aria-label', video.muted ? 'Slå lyden til' : 'Slå lyden fra');
  });
  startButton.addEventListener('pointerenter', warmUp);
  startButton.addEventListener('click', start);
}
