import { paper, spot } from '../cards/chart-paper.js';
import { makeSvg } from '../../assets/js/core/elements.js';
import { symbolUse } from '../game/art.js';
import { FILM, NAMES } from '../game/lines.js';
import { placeOf } from '../game/places.js';

const ISLES = [
  ['ost', 'seks-ost'],
  ['smoer', 'seks-smor'],
  ['hvede', 'seks-bolle'],
];
const LAST = 6.3;

const piece = (id, { x, y }, size, className) => {
  const node = symbolUse('ting', id, className);
  for (const [name, value] of Object.entries({
    x: x - size / 2,
    y: y - size / 2,
    width: size,
    height: size,
  }))
    node.setAttribute(name, value);
  return node;
};

/** In a group of its own, as browsers disagree on the middle of a picture that is moved by x and y. */
const popUp = (className, picture) => makeSvg('g', { class: className }, picture);

const div = (className, ...children) => {
  const node = document.createElement('div');
  node.className = className;
  node.append(...children);
  return node;
};

const filmSheet = () => {
  const sheet = paper();
  const home = spot({ x: 0, z: -4 });
  const fog = spot(placeOf('seks'));
  const isles = ISLES.map(([id]) => spot(placeOf(id)));
  const route = makeSvg('path', { class: 'film-rute' });
  const [ost, smoer, hvede] = isles;
  const asked = makeSvg('text', { x: fog.x, y: fog.y + 18, class: 'film-spoerg' });
  const shadow = symbolUse('ting', 'kort-krakost', 'film-skygge');
  asked.textContent = '6,0?';
  route.setAttribute(
    'd',
    `M${home.x},${home.y}C${ost.x - 40},${home.y - 60} ${ost.x + 30},${ost.y + 70} ${ost.x - 34},${ost.y - 40}S${smoer.x + 90},${smoer.y + 60} ${smoer.x + 52},${smoer.y - 6}S${hvede.x - 150},${hvede.y + 40} ${hvede.x - 50},${hvede.y - 40}S${fog.x + 60},${fog.y + 90} ${fog.x + 6},${fog.y + 40}`,
  );
  for (const [name, value] of Object.entries({ x: 120, y: 60, width: 460, height: 460 }))
    shadow.setAttribute(name, value);
  sheet.append(route, piece('kort-seks', fog, 230, 'film-taage'), asked);
  ISLES.forEach(([id, six], i) => {
    const at = isles[i];
    sheet.append(
      popUp(`film-oe film-oe-${i}`, piece(`kort-${id}`, at, 124)),
      popUp(`film-seks film-oe-${i}`, piece(six, { x: at.x + 34, y: at.y - 52 }, 64)),
    );
  });
  sheet.append(shadow);
  route.style.setProperty('--laengde', '2200');
  return sheet;
};

export const createFilmChart = (host, { sound, still }) => {
  const sheet = filmSheet();
  const face = symbolUse('folk', 'kaptajn-peger');
  const words = document.createElement('span');
  const who = document.createElement('b');
  const line = div('film-linje', div('film-ansigt', face), div('film-ord', who, words));
  const roll = div(
    'film-kort',
    div('film-ark', sheet),
    div('film-rulle venstre'),
    div('film-rulle hoejre'),
  );
  who.textContent = NAMES.kaptajn;
  face.setAttribute('viewBox', '12 24 96 96');
  face.firstChild.setAttribute('width', '120');
  face.firstChild.setAttribute('height', '160');
  host.append(roll, line);

  let step = -1;
  const steps = [
    [0, () => (roll.classList.add('aaben'), sound.play('paper'))],
    [0.7, () => ((words.textContent = FILM.chart), line.classList.add('vis'))],
    [
      0.75,
      () => {
        roll.classList.add('oeer');
        sound.play('talk', { who: 'kaptajn' });
      },
    ],
    [1.9, () => roll.classList.add('rute')],
    [3.8, () => (roll.classList.add('skygge'), sound.play('kraken'))],
    [
      4.35,
      () => {
        words.textContent = FILM.shadow;
        sound.play('talk', { who: 'kaptajn' });
      },
    ],
    [5.6, () => (roll.classList.remove('aaben'), sound.play('paper'))],
    [5.9, () => line.classList.remove('vis')],
  ];

  return {
    length: LAST,
    update(at) {
      while (step + 1 < steps.length && steps[step + 1][0] <= at) steps[(step += 1)][1]();
      if (still && at > 1) roll.classList.add('rute');
    },
    remove() {
      roll.remove();
      line.remove();
    },
  };
};
