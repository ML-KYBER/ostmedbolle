import { steder } from '../assets/js/places/place-data.js';
import { setupConsent } from '../assets/js/privacy/consent.js';
import { drawOrList } from '../assets/js/core/graphics.js';
import { setupSiteMenu } from '../assets/js/pages/site-menu.js';
import { byId } from '../assets/js/core/elements.js';
import { giveTestsAccess } from '../assets/js/core/test-handle.js';
import { isCompact } from './compact.js';
import { hidePlacesUnderMessage, showFallback, showPlacesUnderMessage } from './fallback.js';
import { linkedNiche } from './guide/deep-link.js';
import { buildScreenReaderList } from './guide/screen-reader-list.js';
import { createTour } from './guide/tour.js';
import { createSearch } from './niches/niche-search.js';
import { createVisit } from './niches/niche-visit.js';
import { showOwnTraces } from './own-traces.js';
import { createCloseView } from './scene/close-view.js';
import { createExtras } from './scene/extras.js';
import { layoutTower } from './scene/layout.js';
import { createLift } from './scene/stage-lift.js';
import { createSheets } from './sheets.js';
import { createStepButtons } from './step-buttons.js';
import { towerFrom } from './tower-data.js';

const CONTROLS = ['bund', 'sog', 'alle'];

const wrap = byId('taarn');
const canvas = byId('laerred');

const isDark = () => document.documentElement.classList.contains('dark');

const listenToKeys = ({ niches, sheets, search }) => {
  canvas.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || sheets.focusIndex < 0) return;
    event.preventDefault();
    sheets.openCard(niches[sheets.focusIndex], true);
  });
  addEventListener('keydown', event => {
    if (event.key !== 'Escape' || search.isOpen() || event.defaultPrevented) return;
    sheets.closeTop();
  });
};

const followTheme = stage => {
  const menu = document.querySelector('.sm');
  const follow = () => {
    stage.setNight(isDark());
    menu?.classList.toggle('sm-nat', isDark());
  };
  new MutationObserver(follow).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
  follow();
};

const watchContext = ({ stage, walker, niches, ride }) => {
  const lost = on => {
    byId('tabt').hidden = !on;
    if (on) showPlacesUnderMessage(niches);
    else {
      hidePlacesUnderMessage();
      stage.resize();
    }
    const wasRiding = ride.active;
    if (on) ride.abort();
    if (!(on && wasRiding)) walker.lock(on);
  };
  canvas.addEventListener('webglcontextlost', () => lost(true));
  canvas.addEventListener('webglcontextrestored', () => lost(false));
};

const watchWindow = ({ stage, sheets }) => {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) stage.wake();
  });
  addEventListener('resize', () => {
    stage.resize();
    sheets.sync();
  });
};

const createLock =
  ({ walker, visit, tour, sheets, search }) =>
  on => {
    document.body.dataset.laast = on ? 'ja' : '';
    walker.lock(on);
    if (on) {
      visit.cancel();
      tour.stop();
      sheets.closeAll();
      search.close();
      if (CONTROLS.some(id => byId(id).contains(document.activeElement)))
        canvas.focus({ preventScroll: true });
    }
    for (const id of CONTROLS) byId(id).inert = on;
  };

const letTestsIn = ({
  tower,
  layout,
  stage,
  walker,
  sheets,
  closeView,
  extras,
  traces,
  lockControls,
}) =>
  giveTestsAccess('bolletaarn', {
    tower,
    layout,
    scene: stage,
    walker,
    page: {
      openCard: index => sheets.openCard(tower.niches[index]),
      closeCard: sheets.closeCard,
      lock: lockControls,
      plate: sheets.plate,
      traces,
      ride: extras.ride,
      sound: extras.sound,
      closeView,
      get focusIndex() {
        return sheets.focusIndex;
      },
    },
  });

const start = async () => {
  const tower = towerFrom(steder);
  const { niches } = tower;
  const layout = layoutTower(niches.length, tower.landings);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [{ createTowerScene }, { createWalker }] = await Promise.all([
    import('./scene/scene.js'),
    import('./walker/walker.js'),
  ]);
  const stage = createTowerScene(canvas, tower, layout, { night: isDark(), still });
  const walker = createWalker(stage, tower, layout, { still });
  const lift = createLift(wrap, stage, byId('topbar'));
  const sheets = createSheets({ wrap, canvas, niches, lift });
  const closeView = createCloseView({ stage, walker, layout, still, onSettled: sheets.sync });
  const extras = createExtras({
    stage,
    walker,
    layout,
    card: sheets.card,
    lock: on => lockControls(on),
    sync: () => moved(walker.progress, walker.nearest),
    closeView,
    still,
  });
  const tour = createTour({ walker, niches, layout, still, onStart: sheets.closeAll });
  const visit = createVisit({ walker, layout, still, onOpen: sheets.openCard });
  const search = createSearch({ niches, onChoose: visit.goTo });
  const reader = buildScreenReaderList(niches, visit.goTo);
  const traces = showOwnTraces(stage, niches);
  const showSteps = createStepButtons({ stage, walker, layout, still });

  const moved = (slot, index) => {
    extras.moved(slot);
    wrap.dataset.slot = slot.toFixed(2);
    showSteps(slot);
    sheets.follow(index);
  };

  walker.onMove(moved);
  walker.onArrive(index => {
    if (!tour.running) reader.announce(niches[index] ?? null);
    extras.arrived(niches[index]);
    sheets.sync();
    visit.arrived(niches[index]);
  });
  walker.onTap((x, y) => {
    const index = stage.nicheNear(x, y);
    if (index < 0) {
      sheets.closeCard();
      if (isCompact()) sheets.closeLegend();
    } else if (index === sheets.focusIndex) sheets.openCard(niches[index]);
    else visit.goTo(niches[index]);
  });
  byId('luk').addEventListener('click', sheets.closeCard);

  listenToKeys({ niches, sheets, search });
  followTheme(stage);
  watchContext({ stage, walker, niches, ride: extras.ride });
  watchWindow({ stage, sheets });

  const lockControls = createLock({ walker, visit, tour, sheets, search });

  wrap.dataset.nicher = String(niches.length);
  wrap.dataset.top = String(layout.topSlot);
  letTestsIn({ tower, layout, stage, walker, sheets, closeView, extras, traces, lockControls });

  const linked = linkedNiche(niches);
  if (linked) walker.goTo(layout.slotOf(linked.index), { instant: true });
  moved(walker.progress, layout.indexAt(walker.progress));
  if (linked) sheets.openCard(linked);
};

setupConsent();
setupSiteMenu();

const fallBack = failed => {
  const { niches } = towerFrom(steder);
  byId('tabt').hidden = !failed;
  if (failed) showPlacesUnderMessage(niches);
  else showFallback(niches);
};

byId('genindlaes').addEventListener('click', () => location.reload());
drawOrList(start, fallBack);
