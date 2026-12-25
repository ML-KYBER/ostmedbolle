import { footer, hero, query, root, themeMeta } from '../core/dom.js';
import { ASSET_VERSION, reducedMotion } from '../core/config.js';
import { state } from '../core/state.js';
import { sound } from '../core/sound.js';
import { hideHdr, initHdr, playHdrBoom } from './space-hdr.js';
import { squishLogo } from '../page/logo.js';
import { clamp } from '../core/utils.js';

const space = query('.space'),
  spaceCanvas = query('.space canvas');

let introScene = null,
  introTimers = [],
  stopBreathing = () => {},
  breathing = false,
  markLanded = () => {};

export const introLanded = new Promise(resolve => (markLanded = resolve));

const speechBox = query('.space-say'),
  speechText = query('.space-say .typed');

const speechChars = [];

let speechTimer = 0;

const pauseAfter = character => {
  if (character === ',') return 300;
  return character === ' ' ? 70 : 32 + Math.random() * 30;
};

const resetSpeech = () => {
  clearTimeout(speechTimer);
  speechBox.classList.remove('gone', 'done');
  for (const letter of speechChars) letter.classList.remove('on');
};

const typeSpeech = () => {
  resetSpeech();
  if (reducedMotion) {
    for (const letter of speechChars) letter.classList.add('on');
    speechBox.classList.add('done');
    return;
  }
  let i = 0;
  const typeNext = () => {
    if (!state.introPlaying) return;
    const letter = speechChars[i++];
    letter.classList.add('on');
    if (i >= speechChars.length) {
      speechBox.classList.add('done');
      return;
    }
    speechTimer = setTimeout(typeNext, pauseAfter(letter.textContent));
  };
  speechTimer = setTimeout(typeNext, 1700);
};

const setDeepSpace = on => {
  root.classList.toggle('deep', on);
  if (themeMeta) themeMeta.content = on ? '#03040a' : state.themeColor;
};

export const startBreathing = () => {
  if (breathing || !state.introPlaying || !sound.live || space.classList.contains('boom')) return;
  breathing = true;
  stopBreathing = sound.breathe();
};

const landHome = () => {
  if (!state.introPlaying) return;
  state.introPlaying = false;
  state.introFullscreen = false;
  introTimers.forEach(clearTimeout);
  introTimers = [];
  space.hidden = true;
  space.classList.remove('ready', 'boom', 'calm', 'fade', 'marked', 'swap');
  hideHdr();
  stopBreathing();
  resetSpeech();
  if (introScene) introScene.stop();
  setDeepSpace(false);
  root.classList.remove('in-space', 'veil');
  if (!root.classList.contains('enter')) root.classList.remove('pre');
  setTimeout(() => root.classList.remove('pre', 'enter'), 1500);
  hero.main.inert = false;
  footer.inert = false;
  if (document.activeElement && document.activeElement !== document.body)
    document.activeElement.blur();
  if (!reducedMotion) squishLogo();
  markLanded();
};

const startIntro = () => {
  state.introPlaying = true;
  state.introFullscreen = true;
  hero.main.inert = true;
  footer.inert = true;
  root.classList.add('in-space', 'pre', 'veil');
  setDeepSpace(true);
  prepareInkMark();
  initHdr();
  const bailOut = () => {
    if (state.introPlaying && !space.classList.contains('fade')) {
      setDeepSpace(false);
      state.introFullscreen = false;
      root.classList.remove('pre', 'veil');
      space.classList.add('fade');
      introTimers.push(setTimeout(landHome, 850));
    }
  };
  introTimers.push(setTimeout(bailOut, 45000));
  import(new URL(`assets/js/intro/bollenaut.js?v=${ASSET_VERSION}`, location.href).href)
    .then(bollenaut => {
      if (!state.introPlaying) return;
      introScene = bollenaut.create(
        spaceCanvas,
        reducedMotion,
        (window.bmoGlb || Promise.resolve(null)).then(buffer => buffer || 'assets/bollenaut.glb'),
        {
          boom: explodeIntro,
          launch: () => {
            clearTimeout(speechTimer);
            speechBox.classList.add('gone');
          },
        },
      );
      introScene.ready.then(
        () =>
          introTimers.push(
            setTimeout(() => {
              let frames = 0;
              const startTime = performance.now(),
                countFrame = () => {
                  if (!state.introPlaying) return;
                  frames++;
                  const elapsed = performance.now() - startTime;
                  if (elapsed < 1500) requestAnimationFrame(countFrame);
                  else if (frames < 18 && elapsed < 2500) bailOut();
                };
              requestAnimationFrame(countFrame);
            }, 600),
          ),
        bailOut,
      );
      introScene.start();
      space.classList.add('ready');
      introTimers.push(setTimeout(typeSpeech, reducedMotion ? 0 : 2650));
      startBreathing();
    })
    .catch(bailOut);
  for (const eventName of ['pointerdown', 'touchend'])
    space.addEventListener(
      eventName,
      () => {
        sound.init().then(startBreathing);
      },
      { passive: true },
    );
  space.focus({ preventScroll: true });
};

let inkStarted = false;

const prepareInkMark = () => {
  if (inkStarted) return;
  inkStarted = true;
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 640;
    const inkCtx = canvas.getContext('2d');
    inkCtx.drawImage(img, 0, 0, 640, 640);
    const imageData = inkCtx.getImageData(0, 0, 640, 640),
      pixels = imageData.data;
    for (let i = 0; i < pixels.length; i += 4) {
      const redness = (pixels[i] - (pixels[i + 1] + pixels[i + 2]) / 2) / 255;
      pixels[i + 3] = Math.round(clamp((redness - 0.18) / 0.35, 0, 1) * pixels[i + 3]);
      pixels[i] = 43;
      pixels[i + 1] = 29;
      pixels[i + 2] = 20;
    }
    inkCtx.putImageData(imageData, 0, 0);
    query('.space-mark .ink').src = canvas.toDataURL('image/png');
  };
  img.src = 'assets/bmo-logo.webp';
};

function explodeIntro(x, y) {
  if (!state.introPlaying) return;
  if (reducedMotion) {
    setDeepSpace(false);
    state.introFullscreen = false;
    root.classList.remove('pre', 'veil');
    space.classList.add('fade');
    introTimers = [setTimeout(landHome, 850)];
    return;
  }
  sound.boom(1);
  space.style.setProperty('--bx', `${Math.round(x)}px`);
  space.style.setProperty('--by', `${Math.round(y)}px`);
  space.classList.add('boom');
  stopBreathing();
  playHdrBoom(x, y);
  introTimers = [
    setTimeout(() => space.classList.add('marked'), 1300),
    setTimeout(() => {
      setDeepSpace(false);
      state.introFullscreen = false;
      const markRect = query('.space-mark').getBoundingClientRect(),
        logoRect = query('.logo img').getBoundingClientRect();
      space.style.setProperty(
        '--sx',
        `${Math.round(logoRect.left + logoRect.width / 2 - innerWidth / 2)}px`,
      );
      space.style.setProperty(
        '--sy',
        `${Math.round(logoRect.top + logoRect.height / 2 - innerHeight / 2)}px`,
      );
      space.style.setProperty('--ss', (logoRect.width / (markRect.width || 1)).toFixed(4));
      space.classList.add('swap', 'calm');
    }, 3500),
    setTimeout(() => root.classList.add('enter'), 4300),
    setTimeout(landHome, 5050),
  ];
}

export function setupSpaceIntro() {
  for (const character of query('.space-say .sr').textContent) {
    const node = document.createElement(character === '\n' ? 'br' : 'span');
    if (character !== '\n') node.textContent = character;
    speechText.append(node);
  }
  speechChars.push(...speechText.querySelectorAll('span'));
  if (root.classList.contains('no-space')) {
    space.hidden = true;
    markLanded();
  } else startIntro();
}

export const openSpaceScene = () => {
  if (state.introPlaying) return;
  space.hidden = false;
  startIntro();
};
