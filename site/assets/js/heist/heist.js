import { ASSET_VERSION } from '../core/config.js';
import { beginPursuit } from './pursuit.js';

const SPRITE = `assets/heist.svg?v=${ASSET_VERSION}`;
const STYLE = `assets/css/heist.css?v=${ASSET_VERSION}`;
const LOAD_MS = 6000;
const CARD_MS = 340;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

let running = false;

const loadStyle = () =>
  new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = STYLE;
    const fail = () => {
      link.remove();
      reject(new Error('style'));
    };
    const timer = setTimeout(fail, LOAD_MS);
    link.onload = () => {
      clearTimeout(timer);
      resolve(link);
    };
    link.onerror = () => {
      clearTimeout(timer);
      fail();
    };
    document.head.append(link);
  });

const loadSprite = async () => {
  const answer = await fetch(SPRITE, { signal: AbortSignal.timeout(LOAD_MS) });
  if (!answer.ok || !(await answer.text()).includes('id="politibil"')) throw new Error('sprite');
};

export async function startHeist(ctx) {
  if (running) return;
  running = true;
  const style = loadStyle();
  try {
    const [link] = await Promise.all([style, loadSprite(), wait(CARD_MS)]);
    if (ctx.busy() || !document.querySelector('#kiosk').hidden) throw new Error('busy');
    beginPursuit(ctx, SPRITE, () => {
      link.remove();
      running = false;
    });
  } catch (error) {
    style.then(link => link.remove()).catch(() => {});
    running = false;
  }
}
