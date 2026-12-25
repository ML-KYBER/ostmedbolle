import { h, icon } from '../core/dom.js';
import { SIZES } from './showcase-frames.js';
import { detailsScene, gradesScene, placeScene, publishScene } from './showcase-review.js';
import { homeScene, instagramScene, placesScene, statsScene } from './showcase-screens.js';
import {
  exportScene,
  homeScreenScene,
  newsletterScene,
  securityScene,
  trashScene,
} from './showcase-more.js';

const wide = matchMedia('(min-width: 900px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const appKind = isWide => (isWide ? 'pc' : 'tlf');

const SCENES = [
  {
    title: 'Hjem',
    glyph: 'hjem',
    kind: appKind,
    build: homeScene,
    text: 'Tallene, kladderne og det nyeste i logbogen samlet ét sted. Her ses også, om noget venter på at komme på kortet.',
  },
  {
    title: 'Vælg stedet',
    group: 'Ny anmeldelse',
    glyph: 'plus',
    kind: () => 'tlf',
    build: placeScene,
    text: 'En anmeldelse starter med stedet. Søg blandt de kendte steder, eller tilføj et nyt.',
  },
  {
    title: 'Giv karakterer',
    group: 'Ny anmeldelse',
    glyph: 'folk',
    kind: () => 'tlf',
    build: gradesScene,
    text: 'Bollen, osten, smørret, kaffen og det søde får op til seks boller hver. Scoren regner sig selv ud efter holdets egen regel.',
  },
  {
    title: 'Detaljer',
    group: 'Ny anmeldelse',
    glyph: 'kopi',
    kind: () => 'tlf',
    build: detailsScene,
    text: 'Dato, ost, pris og link til opslaget. Den private note kan kun holdet læse, og den kommer aldrig på kortet.',
  },
  {
    title: 'Udgiv med Face ID',
    group: 'Ny anmeldelse',
    glyph: 'face',
    kind: isWide => (isWide ? 'par' : 'tlf'),
    build: publishScene,
    text: 'Kortet vises, præcis som det kommer til at se ud. Et tryk og Face ID, så er anmeldelsen ude.',
  },
  {
    title: 'Steder',
    glyph: 'sted',
    kind: appKind,
    build: placesScene,
    text: 'Alle steder i én liste med filtre for bydel og manglende åbningstider. Navn, tider og bollen på kortet rettes samme sted.',
  },
  {
    title: 'Instagram-kort',
    glyph: 'foto',
    kind: () => 'story',
    build: instagramScene,
    text: 'Kort til opslag og story bliver lavet ud fra anmeldelsen. Læg et foto bag, kopiér teksten og hent billedet.',
  },
  {
    title: 'Statistik',
    glyph: 'graf',
    kind: appKind,
    build: statsScene,
    text: 'Besøg lige nu og dag for dag, og hvor folk kommer fra. Uden cookies, og kun holdet kan læse tallene.',
  },
  {
    title: 'Nyhedsbrev',
    glyph: 'brev',
    kind: () => 'tlf',
    build: newsletterScene,
    text: 'Dem, der har skrevet sig op, med navn og tidspunkt. Listen bruges kun til\u00a0nyhedsbrevet.',
  },
  {
    title: 'Sikkerhed og logbog',
    glyph: 'skjold',
    kind: appKind,
    build: securityScene,
    text: 'Hvert lag bliver tjekket, mens man kigger. Logbogen skriver alt ned, og ingen linje kan rettes bagefter.',
  },
  {
    title: 'Papirkurv',
    glyph: 'skrald',
    kind: () => 'tlf',
    build: trashScene,
    text: 'Alt kan fortrydes i ti sekunder. Det, der slettes, ligger i papirkurven i 30 dage.',
  },
  {
    title: 'Eksport',
    glyph: 'eksport',
    kind: appKind,
    build: exportScene,
    text: 'Alle anmeldelser som regneark til Excel eller Numbers, og den underskrevne fil, som kortet bygger på.',
  },
  {
    title: 'Hjemmeskærm og nat',
    glyph: 'maane',
    kind: () => 'par',
    build: () =>
      homeScreenScene(document.documentElement.classList.contains('dark') ? 'fv-dag' : 'dark'),
    text: 'Studio ligger på hjemmeskærmen som en app og kan skifte til nattens farver.',
  },
];

const dialog = document.getElementById('fremvis');
const track = dialog.querySelector('.fremvis-spor');
const list = dialog.querySelector('.fremvis-liste');
const dots = dialog.querySelector('.fremvis-prikker');
const status = dialog.querySelector('.fremvis-status');
const back = dialog.querySelector('.fremvis-pil.forrige');
const next = dialog.querySelector('.fremvis-pil.naeste');
const closer = dialog.querySelector('.fremvis-luk');

let current = 0;
let session = null;
let settleTimer = 0;
let wheelLock = 0;
let swipeStart = null;
let countTimer = 0;

function endCard() {
  return h(
    'div.kort.fremvis-slut',
    h('p', icon('laas'), 'Og det hele er låst'),
    h(
      'button.btn.lille.ost',
      { type: 'button', onclick: showProtection },
      icon('skjold'),
      'Sådan er det beskyttet',
    ),
  );
}

function sceneNode(scene, index) {
  const kind = scene.kind(wide.matches);
  const made = scene.build(kind === 'pc', wide.matches);
  const frames = made instanceof Node ? made : made.frames;
  const last = index === SCENES.length - 1;
  return {
    ready: made.ready,
    node: h(
      'article.fremvis-scene',
      { 'aria-labelledby': `fremvis-s${index}`, dataset: { i: index } },
      h(
        'div.fremvis-scene-skaerm',
        { dataset: { kind } },
        h('div.fv-ramme', { inert: true, 'aria-hidden': 'true' }, frames),
        last ? endCard() : null,
      ),
      h(
        'div.fremvis-tekst',
        scene.group ? h('p.fremvis-gruppe', scene.group) : null,
        h('h3', { id: `fremvis-s${index}` }, scene.title),
        h('p', scene.text),
      ),
    ),
  };
}

function build() {
  const made = SCENES.map(sceneNode);
  track.replaceChildren(...made.map(item => item.node));
  const item = (scene, index) =>
    h(
      'li',
      h(
        'button',
        { type: 'button', onclick: () => go(index) },
        icon(scene.glyph, 's'),
        scene.title,
      ),
    );
  const rows = [];
  let group = null;
  SCENES.forEach((scene, index) => {
    if (!scene.group) {
      group = null;
      rows.push(item(scene, index));
      return;
    }
    if (!group) {
      group = h('ol', { 'aria-label': scene.group });
      rows.push(h('li.fremvis-gruppe', h('p.gruppe', scene.group), group));
    }
    group.append(item(scene, index));
  });
  list.replaceChildren(...rows);
  dots.replaceChildren(
    ...SCENES.map((scene, index) =>
      h('button', { type: 'button', 'aria-label': scene.title, onclick: () => go(index) }, h('i')),
    ),
  );
  return Promise.all(made.map(item => item.ready).filter(Boolean));
}

function fit() {
  const stages = [...track.querySelectorAll('.fremvis-scene-skaerm')];
  if (!stages.length) return;
  const box = stages[0].getBoundingClientRect();
  const frame = dialog.getBoundingClientRect();
  dialog.style.setProperty('--fv-midt', `${Math.round(box.top - frame.top + box.height / 2)}px`);
  for (const stage of stages) {
    const size = SIZES[stage.dataset.kind];
    const width = (!wide.matches && size.narrow) || size.w;
    const room = wide.matches ? [48, 48] : [124, 20];
    const scale = Math.min((box.width - room[0]) / width, (box.height - room[1]) / size.h);
    stage.style.setProperty('--s', String(Math.max(0.1, Math.round(scale * 1000) / 1000)));
  }
}

function markMore() {
  list.toggleAttribute('data-mer', list.scrollHeight - list.clientHeight - list.scrollTop > 1);
}

function showRow(index) {
  const row = list.querySelectorAll('button')[index];
  if (row && list.scrollHeight > list.clientHeight) {
    const pane = list.getBoundingClientRect();
    const spot = row.getBoundingClientRect();
    const room = parseFloat(getComputedStyle(document.documentElement).fontSize) * 2.6;
    if (spot.top < pane.top + 8) list.scrollTop += spot.top - pane.top - 8;
    else if (spot.bottom > pane.bottom - room) list.scrollTop += spot.bottom - pane.bottom + room;
  }
  markMore();
}

const resize = new ResizeObserver(() => {
  fit();
  if (wide.matches) showRow(current);
  if (!wide.matches) track.scrollTo({ left: current * track.clientWidth, behavior: 'instant' });
});

function scenes() {
  return [...track.children];
}

function countDown(scene) {
  const counter = scene.querySelector('.fv-fortryd .ned');
  if (!counter) return;
  clearInterval(countTimer);
  let left = 10;
  counter.textContent = String(left);
  if (calm.matches) return;
  countTimer = setInterval(() => {
    left -= 1;
    counter.textContent = String(left);
    if (left <= 4) clearInterval(countTimer);
  }, 1000);
}

function play(index) {
  const scene = scenes()[index];
  if (!scene || scene.classList.contains('spil')) return;
  scene.classList.add('spil');
  countDown(scene);
}

function mark(index) {
  current = index;
  scenes().forEach((scene, place) => scene.classList.toggle('aktiv', place === index));
  const buttons = [[...list.querySelectorAll('button')], [...dots.children]];
  for (const group of buttons) {
    group.forEach((button, place) => {
      if (place === index) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
  }
  if (wide.matches) showRow(index);
  back.disabled = index === 0;
  next.disabled = index === SCENES.length - 1;
}

function say() {
  const text = `${SCENES[current].title}, ${current + 1} af ${SCENES.length}`;
  if (status.textContent !== text) status.textContent = text;
}

function go(index, { instant = false } = {}) {
  const target = Math.max(0, Math.min(SCENES.length - 1, index));
  mark(target);
  say();
  if (wide.matches || instant) {
    if (!wide.matches) track.scrollTo({ left: target * track.clientWidth, behavior: 'instant' });
    play(target);
    return;
  }
  track.scrollTo({
    left: target * track.clientWidth,
    behavior: calm.matches ? 'instant' : 'smooth',
  });
  play(target);
}

function settle() {
  if (wide.matches) return;
  const index = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  if (index !== current) mark(index);
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    say();
    play(current);
  }, 140);
}

function onKey(event) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const moves = {
    ArrowRight: current + 1,
    ArrowLeft: current - 1,
    Home: 0,
    End: SCENES.length - 1,
  };
  if (!(event.key in moves)) return;
  event.preventDefault();
  go(moves[event.key]);
  if (!wide.matches && document.activeElement?.closest('.fremvis-prikker')) {
    dots.children[current]?.focus();
  }
}

function onWheel(event) {
  if (
    !wide.matches ||
    Math.abs(event.deltaX) < 24 ||
    Math.abs(event.deltaX) < Math.abs(event.deltaY)
  )
    return;
  if (Date.now() < wheelLock) return;
  wheelLock = Date.now() + 650;
  go(current + Math.sign(event.deltaX));
}

function onPointerDown(event) {
  if (!wide.matches || !event.target.closest('.fremvis-scene-skaerm')) return;
  swipeStart = { x: event.clientX, y: event.clientY };
}

function onPointerUp(event) {
  if (!swipeStart) return;
  const dx = event.clientX - swipeStart.x;
  const dy = event.clientY - swipeStart.y;
  swipeStart = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(current + (dx < 0 ? 1 : -1));
}

function empty() {
  session = null;
  [track, list, dots].forEach(part => part.replaceChildren());
}

function finish() {
  if (!session) return;
  const { opener, byKeyboard, after } = session;
  session = null;
  resize.disconnect();
  clearInterval(countTimer);
  clearTimeout(settleTimer);
  dialog.classList.remove('lukker');
  dialog.close();
  empty();
  if (byKeyboard) opener.focus();
  else if (document.activeElement === opener) opener.blur();
  after?.();
}

function close(after, now = false) {
  if (!session || dialog.classList.contains('lukker')) return;
  session.after = after;
  if (now || calm.matches) return finish();
  dialog.classList.add('lukker');
  setTimeout(finish, 260);
}

function showProtection({ detail }) {
  close(() => {
    if (!wide.matches) {
      document.getElementById('vaern-knap')?.dispatchEvent(new MouseEvent('click', { detail }));
      return;
    }
    const card = document.querySelector('.vaern');
    card?.classList.remove('fv-se');
    card?.getBoundingClientRect();
    card?.classList.add('fv-se');
    card?.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'instant' : 'smooth' });
  });
}

dialog.addEventListener('keydown', onKey);
dialog.addEventListener('wheel', onWheel, { passive: true });
dialog.addEventListener('pointerdown', onPointerDown);
dialog.addEventListener('pointerup', onPointerUp);
dialog.addEventListener('pointercancel', () => {
  swipeStart = null;
});
dialog.addEventListener('cancel', event => {
  event.preventDefault();
  close(undefined, true);
});
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  const inside =
    event.clientX >= box.left &&
    event.clientX <= box.right &&
    event.clientY >= box.top &&
    event.clientY <= box.bottom;
  if (!inside) close();
});
dialog.addEventListener('close', finish);
track.addEventListener('scroll', settle, { passive: true });
list.addEventListener('scroll', markMore, { passive: true });
back.addEventListener('click', () => go(current - 1));
next.addEventListener('click', () => go(current + 1));
closer.addEventListener('click', () => close());
wide.addEventListener('change', () => {
  if (!session) return;
  const keep = current;
  build().then(() => {
    fit();
    go(keep, { instant: true });
  });
});

export async function openShowcase({ opener, byKeyboard }) {
  if (session) return;
  session = { opener, byKeyboard };
  try {
    await build();
    await document.fonts.ready;
  } catch (error) {
    empty();
    throw error;
  }
  if (!opener.getClientRects().length) return empty();
  dialog.showModal();
  fit();
  resize.observe(dialog);
  go(0, { instant: true });
  if (calm.matches) scenes().forEach(scene => scene.classList.add('spil'));
  if (byKeyboard) next.focus();
  else dialog.focus();
}
