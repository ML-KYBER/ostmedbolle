import { createBank } from './bank.js';

const SITE_FLAG = 'bmo-lyd';

const chosen = () => {
  try {
    return localStorage.getItem(SITE_FLAG) === '1';
  } catch (error) {
    return false;
  }
};

const remember = value => {
  try {
    localStorage.setItem(SITE_FLAG, value ? '1' : '0');
  } catch (error) {
    return;
  }
};

const syncSite = value =>
  import('../../assets/js/core/sound.js')
    .then(({ sound }) => {
      if (sound.on !== value) sound.toggle();
      remember(value);
    })
    .catch(() => {});

export const createSeaSound = () => {
  let on = chosen(),
    context = null,
    bank = null;

  const wake = () => {
    if (!on || document.hidden) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!context) {
      try {
        context = new AudioContextClass();
      } catch (error) {
        return;
      }
      bank = createBank(context);
    }
    if (context.state !== 'running') context.resume().catch(() => {});
  };

  const live = () => on && bank && context.state === 'running' && !document.hidden;

  addEventListener('pointerdown', wake, { capture: true, passive: true });
  addEventListener('pointerup', wake, { capture: true, passive: true });
  addEventListener('keydown', wake, { capture: true, passive: true });
  addEventListener('pagehide', () => context?.suspend().catch(() => {}));
  addEventListener('pageshow', () => context && wake());
  document.addEventListener('visibilitychange', () => {
    if (!context) return;
    if (document.hidden) context.suspend().catch(() => {});
    else wake();
  });

  return {
    get on() {
      return on;
    },
    setOn(value) {
      on = Boolean(value);
      remember(on);
      syncSite(on);
      if (on) wake();
      else bank?.hush();
      return on;
    },
    play(name, options) {
      if (live()) bank.play(name, options);
    },
    loop(name, level) {
      if (live()) bank.loop(name, level);
    },
    hush() {
      bank?.hush();
    },
  };
};
