import { make } from '../core/elements.js';
import { townSymbol } from './figures.js';

const MARGIN = 12;
const REACH = 1.815;

export function barrier(className) {
  const holder = make('div', className);
  holder.append(
    townSymbol('bom-post', { viewBox: '0 0 240 160' }),
    townSymbol('bom-arm', { viewBox: '0 0 240 160', class: 'bom-arm' }),
  );
  holder.setAttribute('aria-hidden', 'true');
  return holder;
}

function dialogueShare(width) {
  if (width > 480) return 0.45;
  return innerHeight <= 640 ? 0.5 : 0.62;
}

export function planGate(section, walker) {
  const width = section.clientWidth;
  const walkerWidth = walker.getBoundingClientRect().width;
  const logo = document.querySelector('main > .logo');
  const crest = logo ? logo.offsetTop + logo.offsetHeight : 90;
  const free = innerHeight * (1 - dialogueShare(width)) - 40 - crest;
  let tall = Math.min(walkerWidth * 1.55, 230, Math.max(free, 60));
  const room = width - 24 - walkerWidth;
  if (tall * 2.2 > room) tall = Math.max(room / 2.2, 70);
  const home = walker.getBoundingClientRect();
  const homeX = home.left + home.width / 2;
  const fit = (homeX - MARGIN - walkerWidth) / REACH;
  if (fit < tall) tall = Math.max(fit, tall * 0.8, 70);
  const left = Math.max(MARGIN, homeX - walkerWidth - tall * REACH);
  const barrierX = left + walkerWidth + tall * 0.02;
  return {
    walkerWidth,
    tall,
    barrierX,
    taellerX: left + walkerWidth + tall * 1.44,
    stopX: left + walkerWidth / 2,
    passX: barrierX + tall * 0.25,
    homeX,
  };
}

export function buildScene(section, plan, withGate) {
  const layer = make('div', 'velk-scene');
  layer.style.setProperty('--tk', `${plan.tall.toFixed(1)}px`);
  layer.style.setProperty('--bx', `${plan.barrierX.toFixed(1)}px`);
  layer.style.setProperty('--tx', `${plan.taellerX.toFixed(1)}px`);
  const bom = barrier('vp-bom');
  const taeller = make('div', 'vp-taeller');
  taeller.append(townSymbol('taeller', { viewBox: '0 0 120 160' }));
  if (withGate) layer.append(bom, taeller);
  const clouds = make('div', 'velk-skyer');
  clouds.setAttribute('aria-hidden', 'true');
  for (let index = 1; index <= 9; index++)
    clouds.append(
      townSymbol(index % 2 ? 'sky-1' : 'sky-2', {
        viewBox: '0 0 200 90',
        class: `velk-sky k${index}`,
      }),
    );
  const plaza = make('div', 'velk-plads');
  section.append(clouds, plaza, layer);
  return { bom, taeller };
}
