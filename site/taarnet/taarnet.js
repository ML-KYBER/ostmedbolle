import { steder } from '../kort/js/place-data.js';
import { setupConsent } from '../assets/js/consent.js';
import { setupSiteMenu } from '../assets/js/site-menu.js?v=2';
import { createCloseView } from './close-view.js';
import { createLinkWriter, linkedNiche } from './deep-link.js';
import { createCard, createPlate } from './niche-card.js';
import { createSearch } from './niche-search.js';
import { showOwnTraces } from './own-traces.js';
import { buildScreenReaderList } from './screen-reader-list.js';
import { createLift } from './stage-lift.js';
import { createExtras } from './tower-extras.js';
import { hidePlacesUnderMessage, showFallback, showPlacesUnderMessage } from './tower-fallback.js';
import { towerFrom } from './tower-data.js';
import { layoutTower } from './tower-layout.js';
import { createLegend } from './tower-legend.js';
import { createTour } from './tower-tour.js';

const NEAR_SLOT = 0.05;
const COMPACT = '(max-width: 699px), (orientation: landscape) and (max-height: 520px)';

const byId = id => document.getElementById(id);
const wrap = byId('taarn');
const canvas = byId('laerred');

const hasWebGL = () => {
  const probe = document.createElement('canvas'),
    gl = probe.getContext('webgl2') || probe.getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(gl);
};

const isDark = () => document.documentElement.classList.contains('dark');

const start = async () => {
  const tower = towerFrom(steder),
    { niches } = tower,
    layout = layoutTower(niches.length, tower.landings),
    still = matchMedia('(prefers-reduced-motion: reduce)').matches,
    [{ createTowerScene }, { createWalker }] = await Promise.all([
      import('./tower-scene.js'),
      import('./tower-walker.js'),
    ]),
    stage = createTowerScene(canvas, tower, layout, { night: isDark(), still }),
    walker = createWalker(stage, tower, layout, { still }),
    lift = createLift(wrap, stage, byId('topbar')),
    closeView = createCloseView({ stage, walker, layout, still, onSettled: () => syncSheets() }),
    writeLink = createLinkWriter(),
    toTop = byId('til-toppen'),
    stepDown = byId('trin-ned'),
    stepUp = byId('trin-op'),
    menu = document.querySelector('.sm'),
    card = createCard(),
    extras = createExtras({
      stage,
      walker,
      layout,
      card,
      lock: on => lockControls(on),
      sync: () => moved(walker.progress, walker.nearest),
      closeView,
      still,
    }),
    plate = createPlate({ onOpen: niche => openCard(niche, true) }),
    legend = createLegend({
      onChange: open => {
        if (open && compact()) closeCard();
        syncSheets();
      },
    }),
    tour = createTour({
      walker,
      niches,
      layout,
      still,
      onStart: () => {
        closeCard();
        legend.close();
      },
    }),
    search = createSearch({ niches, onChoose: niche => goToAndOpen(niche) }),
    reader = buildScreenReaderList(niches, niche => goToAndOpen(niche)),
    traces = showOwnTraces(stage, niches);
  let focusIndex = -1,
    pendingOpen = -1,
    opener = null;

  const compact = () => matchMedia(COMPACT).matches;

  function syncSheets() {
    document.body.dataset.ark = card.isOpen || legend.isOpen ? 'aaben' : '';
    const blocker = card.isOpen ? card.element : legend.isOpen ? legend.element : null;
    lift.update(focusIndex, blocker);
  }

  function openCard(niche, byKeyboard = false) {
    if (compact()) legend.close();
    opener = byKeyboard ? document.activeElement : null;
    card.open(niche);
    plate.show(null);
    wrap.dataset.kort = niche.slug;
    syncSheets();
    if (byKeyboard) card.element.focus({ preventScroll: true });
  }

  function closeCard() {
    if (!card.isOpen) return;
    const hadFocus = card.element.contains(document.activeElement),
      back = opener;
    opener = null;
    card.close();
    wrap.dataset.kort = '';
    plate.show(niches[focusIndex] ?? null);
    syncSheets();
    if (hadFocus) (back?.isConnected ? back : canvas).focus({ preventScroll: true });
  }

  function goToAndOpen(niche) {
    const slot = layout.slotOf(niche.index);
    pendingOpen = niche.index;
    walker.goTo(slot, { instant: still });
    if (pendingOpen === niche.index && Math.abs(walker.progress - slot) < NEAR_SLOT) {
      pendingOpen = -1;
      openCard(niche);
    }
  }

  const moved = (slot, index) => {
    extras.moved(slot);
    wrap.dataset.slot = slot.toFixed(2);
    stepDown.setAttribute('aria-disabled', String(slot < 0.5));
    stepUp.setAttribute('aria-disabled', String(slot > layout.topSlot - 0.5));
    const atTop = slot >= layout.topSlot - 0.5;
    toTop.textContent = atTop ? 'Gå ned' : 'Til toppen';
    if (index === focusIndex) return;
    focusIndex = index;
    const niche = niches[index] ?? null;
    wrap.dataset.fokus = niche?.slug ?? '';
    writeLink(niche);
    if (card.isOpen) {
      if (niche) card.open(niche);
      else closeCard();
      wrap.dataset.kort = niche?.slug ?? '';
    } else plate.show(niche);
    syncSheets();
  };

  walker.onMove(moved);
  walker.onArrive(index => {
    if (!tour.running) reader.announce(niches[index] ?? null);
    extras.arrived(niches[index]);
    syncSheets();
    if (pendingOpen < 0) return;
    const wanted = pendingOpen;
    pendingOpen = -1;
    if (index === wanted) openCard(niches[wanted]);
  });
  walker.onTap((x, y) => {
    const index = stage.nicheNear(x, y);
    if (index < 0) {
      closeCard();
      if (compact()) legend.close();
      return;
    }
    if (index === focusIndex) openCard(niches[index]);
    else goToAndOpen(niches[index]);
  });

  for (const [button, count] of [
    [stepDown, -1],
    [stepUp, 1],
  ])
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') !== 'true') walker.stepBy(count);
    });
  toTop.addEventListener('click', () =>
    walker.goTo(stage.progress >= layout.topSlot - 0.5 ? 0 : layout.topSlot, { instant: still }),
  );
  byId('luk').addEventListener('click', () => {
    closeCard();
  });

  canvas.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || focusIndex < 0) return;
    event.preventDefault();
    openCard(niches[focusIndex], true);
  });
  addEventListener('keydown', event => {
    if (event.key !== 'Escape' || search.isOpen() || event.defaultPrevented) return;
    if (legend.isOpen) legend.close();
    else if (card.isOpen) closeCard();
  });

  const follow = () => {
    stage.setNight(isDark());
    menu?.classList.toggle('sm-nat', isDark());
  };
  new MutationObserver(follow).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
  follow();

  const lost = on => {
    byId('tabt').hidden = !on;
    if (on) showPlacesUnderMessage(niches);
    else {
      hidePlacesUnderMessage();
      stage.resize();
    }
    const riding = extras.ride.active;
    if (on) extras.ride.abort();
    if (!(on && riding)) walker.lock(on);
  };
  canvas.addEventListener('webglcontextlost', () => lost(true));
  canvas.addEventListener('webglcontextrestored', () => lost(false));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) stage.wake();
  });
  addEventListener('resize', () => {
    stage.resize();
    syncSheets();
  });

  const lockControls = on => {
    document.body.dataset.laast = on ? 'ja' : '';
    walker.lock(on);
    if (on) {
      pendingOpen = -1;
      tour.stop();
      closeCard();
      legend.close();
      search.close();
      if (['bund', 'sog', 'alle'].some(id => byId(id).contains(document.activeElement)))
        canvas.focus({ preventScroll: true });
    }
    for (const id of ['bund', 'sog', 'alle']) byId(id).inert = on;
  };

  wrap.dataset.nicher = String(niches.length);
  wrap.dataset.top = String(layout.topSlot);
  window.bolletaarn = {
    tower,
    layout,
    scene: stage,
    walker,
    walkTo: slot => walker.goTo(slot),
    page: {
      openCard: index => openCard(niches[index]),
      closeCard,
      goToAndOpen: index => goToAndOpen(niches[index]),
      lock: lockControls,
      plate,
      legend,
      tour,
      traces,
      ride: extras.ride,
      sound: extras.sound,
      result: extras.result,
      closeView,
      get focusIndex() {
        return focusIndex;
      },
    },
  };

  const linked = linkedNiche(niches);
  if (linked) {
    walker.goTo(layout.slotOf(linked.index), { instant: true });
    moved(walker.progress, layout.indexAt(walker.progress));
    openCard(linked);
  } else moved(walker.progress, layout.indexAt(walker.progress));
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
if (hasWebGL()) start().catch(() => fallBack(true));
else fallBack(false);
