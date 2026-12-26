import { setupConsent } from '../assets/js/privacy/consent.js';
import { canDraw } from '../assets/js/core/graphics.js';
import { setupSiteMenu } from '../assets/js/pages/site-menu.js';
import { byId } from '../assets/js/core/elements.js';
import { decodeSeed, hasSeed } from './bake/seed.js';
import { createDisplay } from './display.js';
import { createBlank, createDrawn } from './fallback.js';
import { createFlow } from './flow.js';
import { keepMenuOverDialogue } from './opening/menu-over.js';
import { createOpening } from './opening/opening.js';
import { orderOfTheDay } from './order.js';
import { loadPlaces, nearestTo } from './places.js';
import { findRefs } from './refs.js';
import { createVerdict } from './bake/verdict.js';

byId('fejl')?.remove();
setupConsent();
setupSiteMenu();
keepMenuOverDialogue();

const refs = findRefs();
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

let figures = null;
let flow = null;
let display = null;

const people = {
  baker: pose => figures?.baker(pose),
  apprentice: pose => figures?.apprentice(pose),
};

const drawnBun = async () => {
  try {
    return await createDrawn(refs.scene);
  } catch {
    return createBlank();
  }
};

const startStage = async () => {
  if (!canDraw()) return null;
  try {
    const { createStage } = await import('./stage/stage.js');
    const { createPeople } = await import('./stage/people.js');
    const stage = createStage(refs.scene, { still, onLost: () => dropStage() });
    try {
      figures = createPeople(refs.scene);
    } catch {
      stage.dispose();
      return null;
    }
    return stage;
  } catch {
    return null;
  }
};

const dropStage = async () => {
  figures = null;
  flow.useDrawn();
  const drawn = await drawnBun();
  delete refs.scene.dataset.visning;
  refs.root.dataset.lage = 'svg';
  display.swap(drawn);
};

const stage = await startStage();
display = createDisplay(stage ?? (await drawnBun()));
refs.root.dataset.lage = stage ? 'webgl' : 'svg';

const order = loadPlaces()
  .then(places => orderOfTheDay(places))
  .catch(() => null);

const crowd = stage ? people : null;
flow = createFlow({ refs, display, stage, people: crowd, still });
const opening = createOpening({ refs, display, people: crowd, flow, order });
const verdict = createVerdict({
  refs,
  display,
  people: crowd,
  still,
  flow,
  nearest: nearestTo,
  order,
});

flow.hooks.finish = () => verdict.play(flow.bake, { own: true, instant: false });

const again = () => {
  verdict.cancel();
  flow.ownHash = '';
  history.replaceState(null, '', `${location.pathname}${location.search}`);
  opening.show();
};

refs.bagIgen.addEventListener('click', again);

const showShared = () => {
  opening.cancel();
  flow.reset();
  flow.ownHash = location.hash;
  flow.bake = decodeSeed(location.hash);
  verdict.play(flow.bake, { own: false, instant: true });
};

addEventListener('hashchange', () => {
  if (location.hash === flow.ownHash || !hasSeed(location.hash)) return;
  showShared();
});

if (hasSeed(location.hash)) showShared();
else opening.show();
