export function setupPirateVideo() {
  const startButton = document.querySelector('.pirat-ind'),
    layer = document.querySelector('.pirat');
  if (!startButton || !layer) return;
  const video = layer.querySelector('video'),
    osd = layer.querySelector('.pirat-osd');
  const modeLabel = layer.querySelector('.pirat-mode'),
    progressFill = layer.querySelector('.pirat-bar i'),
    timeLabel = layer.querySelector('.pirat-tid'),
    muteButton = layer.querySelector('.pirat-lyd');
  const background = [...document.querySelectorAll('main, footer')];
  let active = false,
    furthest = 0,
    seekingUntil = 0,
    direction = 0,
    guardTimer = 0,
    touchY = null,
    byKeyboard = false;
  const formatTime = seconds => {
    seconds = Math.max(0, Math.floor(seconds));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  };
  const updateDisplay = () => {
    const duration = video.duration,
      t = video.currentTime;
    const seeking = performance.now() < seekingUntil;
    modeLabel.textContent = seeking ? (direction > 0 ? '▶▶ FF' : '◀◀ REW') : '▶ PLAYING';
    modeLabel.classList.toggle('blink', !seeking);
    if (!duration) return;
    progressFill.style.width = `${Math.min(1, t / duration) * 100}%`;
    timeLabel.textContent = `${formatTime(t)}  -${formatTime(duration - t)}`;
    osd.classList.toggle('vaek', t > duration - 2);
  };
  const warmUp = () => {
    if (video.preload === 'auto') return;
    video.preload = 'auto';
    video.load();
  };
  const finish = () => {
    if (!active) return;
    active = false;
    clearTimeout(guardTimer);
    const startTime = performance.now();
    const fadeVolume = () => {
      const progress = (performance.now() - startTime) / 1400;
      video.volume = Math.max(0, 1 - progress);
      if (progress < 1) requestAnimationFrame(fadeVolume);
    };
    fadeVolume();
    if (!byKeyboard && layer.contains(document.activeElement)) document.activeElement.blur();
    layer.classList.add('ud');
    setTimeout(() => {
      video.pause();
      document.dispatchEvent(new CustomEvent('pirat', { detail: false }));
      background.forEach(el => {
        el.inert = false;
      });
      if (byKeyboard) startButton.focus({ preventScroll: true });
      layer.classList.add('lys');
      setTimeout(() => {
        layer.hidden = true;
        layer.classList.remove('ind', 'ud', 'lys');
        osd.classList.remove('vaek');
      }, 1850);
    }, 1500);
  };
  const startVideo = e => {
    if (active || !layer.hidden) return;
    active = true;
    byKeyboard = e.detail === 0;
    furthest = 0;
    seekingUntil = 0;
    warmUp();
    document.dispatchEvent(new CustomEvent('pirat', { detail: true }));
    layer.hidden = false;
    try {
      video.currentTime = 0;
    } catch (e) {}
    video.volume = 1;
    progressFill.style.width = '0%';
    timeLabel.textContent = '0:00  -0:00';
    updateDisplay();
    background.forEach(el => {
      el.inert = true;
    });
    muteButton.focus({ preventScroll: true });
    requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('ind')));
    const playing = video.play();
    if (playing && playing.catch) playing.catch(finish);
    guardTimer = setTimeout(finish, 60000);
  };
  const seekBy = delta => {
    if (!active || !video.duration || !delta) return;
    direction = delta > 0 ? 1 : -1;
    const step = Math.min(Math.abs(delta) * 0.004, 0.55) * (direction > 0 ? 1 : 1.35);
    const t = Math.max(
      Math.max(0, furthest - 6),
      Math.min(video.currentTime + direction * step, video.duration - 0.05),
    );
    video.currentTime = t;
    furthest = Math.max(furthest, t);
    seekingUntil = performance.now() + 650;
    updateDisplay();
  };
  video.addEventListener('timeupdate', () => {
    if (!active) return;
    furthest = Math.max(furthest, video.currentTime);
    updateDisplay();
    if (video.duration && video.currentTime >= video.duration - 1.5) finish();
  });
  video.addEventListener('ended', finish);
  addEventListener(
    'wheel',
    e => {
      if (active) {
        e.preventDefault();
        seekBy(e.deltaY);
      }
    },
    { passive: false },
  );
  addEventListener(
    'touchstart',
    e => {
      touchY = active ? e.touches[0].clientY : null;
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    e => {
      if (!active || touchY === null) return;
      e.preventDefault();
      const y = e.touches[0].clientY;
      seekBy((touchY - y) * 3);
      touchY = y;
    },
    { passive: false },
  );
  addEventListener(
    'keydown',
    e => {
      if (!active) return;
      if (e.key === 'Escape') finish();
      else if (e.key === 'Tab' || (e.target === muteButton && (e.key === 'Enter' || e.key === ' ')))
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  muteButton.addEventListener('click', () => {
    video.muted = !video.muted;
    muteButton.classList.toggle('fra', video.muted);
    muteButton.setAttribute('aria-label', video.muted ? 'Slå lyden til' : 'Slå lyden fra');
  });
  startButton.addEventListener('pointerenter', warmUp);
  startButton.addEventListener('click', startVideo);
}
