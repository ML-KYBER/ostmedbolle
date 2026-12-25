import { h, icon } from '../core/dom.js';
import { clock, date } from '../core/format.js';
import { chainCode, lineParts } from '../security/log-lines.js';
import { appScreen, phone } from './showcase-frames.js';
import { homeScene } from './showcase-screens.js';
import { CHECKS, SIGNUPS, TRASH, logLines } from './showcase-data.js';

function back() {
  return h('header.top.kun', h('span.rund', icon('tilbage')));
}

export function newsletterScene(wide) {
  const now = Math.floor(Date.now() / 1000);
  const body = h(
    'section',
    { dataset: { skaerm: 'nyhedsbrev' } },
    back(),
    h('h1', 'Nyhedsbrev'),
    h('p.sub', `${SIGNUPS.length} har skrevet sig op.`),
    h(
      'div.stak.papir-liste.nyhed-liste',
      h(
        'div.kort',
        h(
          'ul.raekker',
          SIGNUPS.map((person, index) =>
            h(
              index === 0 ? 'li.fv-ny' : 'li',
              h(
                'div.rad',
                h(
                  'span.tekst',
                  person.navn ? h('span.navn', person.navn) : h('span.navn.uden', 'Uden navn'),
                  h('span.sub', person.email),
                ),
                h(
                  'time.tid',
                  h('b', date(new Date((now - person.ago) * 1000))),
                  h('small', clock(now - person.ago)),
                ),
              ),
            ),
          ),
        ),
      ),
      h(
        'p.note',
        icon('laas', 's'),
        'Listen er kun til nyhedsbrevet. Man afmelder sig med linket i sin mail.',
      ),
    ),
  );
  return appScreen(wide, { nav: 'nyhedsbrev', tab: 'mere', body });
}

export function securityScene(wide) {
  const lines = logLines();
  const body = h(
    'section',
    { dataset: { skaerm: 'sikkerhed' } },
    back(),
    h('h1', 'Sikkerhed'),
    h(
      'div.stor-status',
      h('span.ok', icon('tjek')),
      h(
        'div',
        h('b', 'Alle 8 tjek er grønne'),
        h('span', `Tjekket lige nu, ${clock(Math.floor(Date.now() / 1000))}`),
      ),
    ),
    h(
      'div.sikker-to',
      h(
        'div.stak',
        h(
          'div.kort',
          h('div.kort-hoved', h('h2', 'Lag for lag')),
          h(
            'ul.tjekliste',
            CHECKS.map(([name, algo, stat], index) =>
              h(
                'li.tjek',
                { style: { '--i': index } },
                h('span.ok.fv-pop', icon('tjek')),
                h('div', h('b', name), h('p.algo', algo), h('p.stat', stat)),
              ),
            ),
          ),
        ),
      ),
      h(
        'div.kort.logbog',
        h('div.kort-hoved', h('h2', 'Logbog'), h('span.tag.groen', 'Kæden er hel')),
        h(
          'div.chips',
          ['Alle', 'Login', 'Ændringer', 'Udgivelser', 'Nøgler og adgang', 'Afvist'].map(
            (text, index) => h('span.chip', { 'aria-pressed': String(index === 0) }, text),
          ),
        ),
        h(
          'ol.log',
          lines.map(line =>
            h(
              'li',
              h('time', h('b', clock(line.tid)), h('small', date(new Date(line.tid * 1000)))),
              h('span', lineParts(line), h('code', chainCode(line.kaede))),
            ),
          ),
        ),
      ),
    ),
  );
  return appScreen(wide, { nav: 'sikkerhed', tab: 'mere', body });
}

export function trashScene(wide) {
  const body = h(
    'section',
    { dataset: { skaerm: 'papirkurv' } },
    back(),
    h('header.titel', h('h1', 'Papirkurv'), h('span.btn.lille.ost.udgiv-knap', 'Udgiv')),
    h('p.sub', 'Slettede ting ligger her i 30 dage. Tallet viser, hvor længe de er her endnu.'),
    h(
      'div.stak.papir-liste',
      h(
        'div.kort',
        h(
          'ul.raekker',
          TRASH.map((thing, index) =>
            h(
              index === 0 ? 'li.fv-ny' : 'li',
              h(
                'div.rad',
                h(
                  `span.dage${thing.dage <= 3 ? '.snart' : ''}`,
                  h('b', String(thing.dage)),
                  h('small', 'dage'),
                ),
                h('span.tekst', h('span.navn', thing.navn), h('span.sub', thing.sub)),
                h('span.btn.lille.papir', 'Gendan'),
              ),
            ),
          ),
        ),
      ),
      h(
        'p.note',
        icon('skjul', 's'),
        'Skjul tager noget af kortet med det samme og kan altid fortrydes. Slet kræver Face ID og ender her.',
      ),
    ),
  );
  const toast = h(
    'div.toast.fv-toast.fv-fortryd',
    h('span', 'Morgenbageren ligger i papirkurven'),
    h('span.btn.lille.papir', 'Fortryd'),
    h('span.ned', '10'),
  );
  return appScreen(wide, { nav: 'papirkurv', tab: 'mere', body, extra: toast });
}

export function exportScene(wide) {
  const card = (title, text, button) =>
    h(
      'div.kort',
      h('div.kort-hoved', h('h2', title)),
      h(
        'div.stak',
        h('p.eksport-tekst', text),
        h('div.stak', h('span.btn.fuld', icon('hent'), button)),
      ),
    );
  const body = h(
    'section',
    { dataset: { skaerm: 'eksport' } },
    back(),
    h('h1', 'Eksport'),
    h(
      'p.eksport-tekst',
      'Hent alle anmeldelser til dit regneark eller den underskrevne fil, som kortet bygger på.',
    ),
    h(
      'div.eksport-liste',
      card(
        'Regneark',
        'Alle anmeldelser, også de skjulte, som en CSV-fil til Excel eller Numbers.',
        'Hent CSV',
      ),
      card(
        'Underskrevet fil',
        'Den seneste udgivelse som JSON, med begge underskrifter.',
        'Hent JSON',
      ),
      card(
        'Statistik',
        'Besøg, kilder, sider og handlinger per dag, som en CSV-fil. Åbnes på denne enhed med holdets nøgle.',
        'Hent statistik',
      ),
    ),
    h('p.fv-fil', icon('tjek', 's'), 'bmo-anmeldelser.csv er hentet'),
  );
  return appScreen(wide, { nav: 'eksport', tab: 'mere', body });
}

export function homeScreenScene(theme) {
  const tiles = Array.from({ length: 19 }, (_, index) =>
    h(index === 9 ? 'span.fv-app' : 'span.fv-felt'),
  );
  tiles[9].append(h('img', { src: '/assets/art/app-180.png', alt: '' }), h('small', 'Studio'));
  const springboard = phone([
    h(
      'div.fv-hjemskaerm',
      h('div.fv-gitter', tiles),
      h('div.fv-dok', h('span.fv-felt'), h('span.fv-felt'), h('span.fv-felt'), h('span.fv-felt')),
    ),
  ]);
  const night = homeScene(false);
  night.querySelector('.fv-skaerm').classList.add(theme);
  night.classList.add('fv-anden');
  return h('div.fv-par.fv-hjem', springboard, night);
}
