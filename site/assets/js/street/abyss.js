import { storage } from '../core/utils.js';
import { loadedGames, state } from '../core/state.js';
import { loadGame } from '../games/loader.js';
import { startGame } from '../games/session.js';
import { leaveGame } from '../games/arcade.js';
import { cheeseBank } from '../cheese/bank.js';
import { createCurtain } from './abyss-curtain.js';
import { createReturn } from './abyss-return.js';

const RECORD = 'bmo-flugt-rekord';
const ADDRESS = '#bolleflugten';
const RISE = 450;
const WAIT = 6000;
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const welcoming = () => root.classList.contains('velkomst');

const keepRecord = sign => {
  const record = sign.querySelector('span');
  const show = (best = +storage.get(RECORD) || 0) => {
    const metres = Math.floor(best);
    record.hidden = !(metres > 0);
    record.textContent = metres > 0 ? `Rekord ${metres} m` : '';
  };
  show();
  document.addEventListener('spil:slut', ({ detail }) => {
    if (detail?.id === 'flugt') show(detail.best);
  });
};

const decoration = className => {
  const el = document.createElement('i');
  el.className = className;
  el.setAttribute('aria-hidden', 'true');
  return el;
};

const followAddress = (sign, walk, way) => {
  const toSign = instant => (instant ? walk.jumpTo(way.sign) : walk.walkOn(way.sign, true));
  const follow = instant => {
    if (location.hash === ADDRESS && !welcoming()) toSign(instant);
  };
  addEventListener('hashchange', () => follow(false));
  document.addEventListener('click', event => {
    const link = event.target instanceof Element && event.target.closest(`a[href="${ADDRESS}"]`);
    if (link && link !== sign && location.hash === ADDRESS) toSign(false);
  });
  follow(true);
};

let loading = null;
const preload = () =>
  (loading ||= loadGame('flugt')
    .then(() => loadedGames.flugt.ready)
    .catch(error => {
      loading = null;
      throw error;
    }));

export function setupAbyss({ section, walker, sign, walk, way }) {
  keepRecord(sign);
  walker.append(decoration('stoev s1'), decoration('stoev s2'));
  const flare = decoration('afgrund-glimt');
  sign.before(flare);
  sign.addEventListener('click', event => {
    event.preventDefault();
    walk.runIn();
  });
  followAddress(sign, walk, way);
  section.addEventListener('gade:skridt', event => {
    if (event.detail.p > way.anchors[way.last]) preload().catch(() => {});
  });

  const curtain = createCurtain(calm);
  let bank = 0;
  let entering = false;
  let moves = 0;
  const home = createReturn({
    section,
    walker,
    sign,
    flare,
    walk,
    curtain,
    calm,
    bankBefore: () => bank,
  });

  const enter = async () => {
    if (entering) return;
    if (welcoming() || state.game) return walk.comeBack('sign');
    entering = true;
    const at = moves;
    curtain.barsOut();
    curtain.rise();
    const ready = await Promise.race([
      Promise.all([preload(), wait(calm.matches ? 0 : RISE)]).then(() => true),
      wait(WAIT).then(() => false),
    ]).catch(() => false);
    entering = false;
    if (!ready || at !== moves || state.game || welcoming()) {
      walk.comeBack('sign');
      curtain.barsBack(true);
      curtain.lift();
      return;
    }
    bank = cheeseBank();
    history.pushState({ flugt: 1 }, '', ADDRESS);
    startGame('flugt');
    loadedGames.flugt.arrive();
    curtain.hide();
  };
  section.addEventListener('gade:mund', enter);

  addEventListener('popstate', event => {
    moves++;
    if (home.wasOwnStep() || event.state?.flugt) return;
    if (state.gameId === 'flugt' && state.game && state.mode !== 'leaving')
      leaveGame(state.keyboardUsed, true);
  });
  addEventListener(
    'click',
    event => {
      if (!home.swallowsClick()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
  document.addEventListener('spil:hjem', event => {
    if (event.detail?.id === 'flugt') home.goHome(event.detail);
  });
}
