import { openDialogue } from '../../assets/js/town/dialogue.js';
import { giveFocus } from '../../assets/js/core/quiet-focus.js';
import { wait } from '../../assets/js/core/timing.js';
import { BAKER_NAME } from '../flow.js';
import { renderOrderResult } from '../order.js';
import { renderPlaces } from '../places.js';
import { createShareButton } from '../share/share-button.js';
import { saveBake } from '../store.js';
import { score, verdict } from './rules.js';
import { encodeSeed } from './seed.js';
import { buildTiles, showScore, turnTile } from './verdict-tiles.js';

const CHEER_FROM = 3;
const GOOD_FROM = 5;
const SOUR_BANDS = ['raa', 'braendt', 'svedet'];
const SETTLE_MS = 700;
const TILE_MS = { bolle: 900, smor: 900, ost: 1100, total: 1100 };

const isSour = scores => SOUR_BANDS.includes(scores.band);

const endingCue = scores => {
  if (scores.total >= GOOD_FROM) return 'top';
  return isSour(scores) ? 'burnt' : 'fine';
};

const moodOf = scores => (scores.total >= CHEER_FROM && !isSour(scores) ? 'cheer' : 'wince');

export const createVerdict = ({ refs, display, people, still, flow, nearest, order }) => {
  const share = createShareButton({ refs, display });
  let run = 0;
  let pending = null;
  let keyboard = false;

  addEventListener('pointerdown', () => (keyboard = false), { capture: true, passive: true });
  addEventListener('keydown', () => (keyboard = true), { capture: true, passive: true });

  const fillAfter = async (scores, mine) => {
    const [places, today] = await Promise.all([nearest(scores).catch(() => []), order]);
    if (mine !== run) return;
    renderPlaces(refs.steder, places);
    refs.steder.closest('.ligner').hidden = places.length === 0;
    refs.bestilling.hidden = !today;
    refs.tilBestilling.hidden = !today;
    if (today) renderOrderResult(refs.bestilling, today, scores);
    refs.efter.hidden = false;
  };

  const finish = (text, mine, focus = false) => {
    if (mine !== run) return;
    refs.domTekst.textContent = text;
    refs.domEfter.hidden = false;
    flow.lockScroll(false);
    if (focus) giveFocus(refs.domTekst, keyboard);
    share.prepare();
  };

  const openPhase = (own, instant) => {
    refs.domEfter.hidden = true;
    refs.efter.hidden = true;
    refs.domTekst.textContent = '';
    refs.bagIgen.textContent = own ? 'Bag igen' : 'Bag din egen';
    flow.phase('dom');
    flow.lockScroll(!instant);
  };

  const serve = (bake, scores, instant) => {
    const arrived = display.view('plate', { instant });
    display.show(bake, 'topped', { instant });
    flow.label('topped');
    people?.apprentice('hold');
    people?.baker(moodOf(scores));
    if (instant) flow.dawn.jump(1);
    else flow.plateDawn();
    return arrived;
  };

  const turnTiles = async (tiles, scores, mine) => {
    await wait(still ? 0 : SETTLE_MS);
    for (const [at, tile] of tiles.entries()) {
      if (mine !== run) return;
      flow.sound.cue('tile', at / (tiles.length - 1));
      if (!still) await turnTile(tile);
      if (mine !== run) return;
      showScore(tile, scores);
      await wait(still ? 0 : TILE_MS[tile.key]);
    }
  };

  const keep = bake => {
    saveBake(bake);
    flow.ownHash = `#${encodeSeed(bake)}`;
    history.replaceState(null, '', flow.ownHash);
  };

  const speak = async text => {
    pending = openDialogue({
      speaker: BAKER_NAME,
      text,
      choices: [{ id: 'videre', label: 'Videre' }],
    });
    await pending;
    pending = null;
  };

  const silence = () => {
    pending?.close();
    pending = null;
  };

  const play = async (bake, { own, instant }) => {
    const mine = ++run;
    silence();
    const scores = score(bake);
    const text = verdict(bake);
    share.hold(bake, scores);
    openPhase(own, instant);
    const tiles = buildTiles(refs.point);
    await serve(bake, scores, instant);
    if (instant) {
      for (const tile of tiles) showScore(tile, scores);
      finish(text, mine);
      await fillAfter(scores, mine);
      return;
    }
    flow.sound.cue('bell');
    await turnTiles(tiles, scores, mine);
    if (mine !== run) return;
    flow.sound.cue(endingCue(scores));
    if (own) keep(bake);
    fillAfter(scores, mine);
    await speak(text);
    finish(text, mine, true);
  };

  const cancel = () => {
    run++;
    silence();
    share.drop();
  };

  refs.tilBestilling.addEventListener('click', event => {
    refs.bestilling.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
    giveFocus(refs.bestilling, event.detail === 0);
  });

  return { play, cancel };
};
