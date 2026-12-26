import { h, icon } from '../core/dom.js';
import { clock } from '../core/format.js';

export const SIZES = {
  tlf: { w: 418, h: 872 },
  pc: { w: 1304, h: 840 },
  par: { w: 800, h: 932, narrow: 616 },
  story: { w: 640, h: 872 },
};

const NAV = [
  ['hjem', 'hjem', 'Hjem'],
  ['steder', 'sted', 'Steder'],
  'Mere',
  ['statistik', 'graf', 'Statistik'],
  ['nyhedsbrev', 'brev', 'Nyhedsbrev'],
  ['sikkerhed', 'skjold', 'Sikkerhed'],
  ['papirkurv', 'skrald', 'Papirkurv'],
  ['eksport', 'eksport', 'Eksport'],
  ['hjaelp', 'hjaelp', 'Hjælp'],
];

const TABS = [
  ['hjem', 'hjem', 'Hjem'],
  ['steder', 'sted', 'Steder'],
  null,
  ['statistik', 'graf', 'Statistik'],
  ['mere', 'mere', 'Mere'],
];

function statusBar() {
  return h(
    'div.fv-status',
    h('b', clock(Math.floor(Date.now() / 1000))),
    h('i.fv-oe'),
    h('span.fv-batteri', h('i')),
  );
}

function sidebar(current) {
  return h(
    'aside.side',
    h(
      'span.side-logo',
      h('img.logo', { src: '/assets/art/bmo-logo.webp', alt: '', width: 53, height: 53 }),
      'Studio',
    ),
    h('span.btn.fuld', icon('plus'), 'Ny anmeldelse', h('kbd', 'N')),
    h(
      'nav.side-nav',
      NAV.map(item =>
        typeof item === 'string'
          ? h('p.gruppe', item)
          : h('a', item[0] === current ? { 'aria-current': 'page' } : {}, icon(item[1]), item[2]),
      ),
    ),
    h(
      'div.side-bund',
      h('span.side-status', h('span.ok.mini', icon('tjek')), 'Alle 8 tjek er grønne'),
      h(
        'div.mig',
        h('span.avatar', 'F'),
        h('span.tekst', h('b', 'Freja'), h('span.sub', 'Log ud')),
        h('span.fv-maane', icon('maane')),
      ),
    ),
  );
}

function tabBar(current) {
  return h(
    'nav.faner',
    TABS.map(item =>
      item
        ? h(
            'a',
            item[0] === current ? { 'aria-current': 'page' } : {},
            h('i', icon(item[1])),
            item[2],
          )
        : h('a.plus', icon('plus')),
    ),
  );
}

export function phone(parts, { theme = '', label = '' } = {}) {
  return h(
    'div.fv-tlf',
    label ? { dataset: { navn: label } } : {},
    h(
      'div.fv-glas',
      h(
        `div.fv-skaerm.fv-tlf-skaerm${theme ? `.${theme}` : ''}`,
        parts,
        statusBar(),
        h('i.fv-streg'),
      ),
    ),
  );
}

function browser(parts) {
  return h(
    'div.fv-pc',
    h(
      'div.fv-bar',
      h('span.fv-lys', h('i'), h('i'), h('i')),
      h('span.fv-adresse', icon('laas', 's'), 'studio.ostmedbolle.dk'),
    ),
    h('div.fv-glas', h('div.fv-skaerm.fv-pc-skaerm', parts)),
  );
}

export function chip(text, index) {
  return h('span.chip', { 'aria-pressed': String(index === 0) }, text);
}

export function appScreen(wide, { nav, tab, body, extra = [], theme = '' }) {
  if (wide) return browser([sidebar(nav), h('div.indhold', body), extra]);
  return phone([h('div.indhold', body), tab ? tabBar(tab) : null, extra], { theme });
}
