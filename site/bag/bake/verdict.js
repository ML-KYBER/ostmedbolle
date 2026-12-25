import { openDialogue } from '../../assets/js/town/dialogue.js';
import { giveFocus } from '../../assets/js/core/quiet-focus.js';
import { wornHat } from '../../assets/js/kiosk/hats.js';
import { formatScore } from './compare.js';
import { encodeSeed } from './seed.js';
import { score, verdict } from './rules.js';
import { byId, el, wait } from '../dom.js';
import { BAKER_NAME } from '../flow.js';
import { renderOrderResult } from '../order.js';
import { renderPlaces } from '../places.js';
import { shareResult } from '../share/share.js';
import { makeSharePicture } from '../share/share-picture.js';
import { saveBake } from '../store.js';

const TILES = [
  ['Bolle', 'bolle'],
  ['Smør', 'smor'],
  ['Ost', 'ost'],
  ['I alt', 'total'],
];
const CHEER_FROM = 3;
const SOUR_BANDS = ['raa', 'braendt', 'svedet'];
const GOOD_FROM = 5;
const BEATS = { settle: 700, between: 900, total: 1100, line: 700 };

const buildTiles = point => {
  point.replaceChildren();
  return TILES.map(([label, key]) => {
    const tile = el('div', key === 'total' ? 'flise i-alt' : 'flise');
    tile.dataset.punkt = key;
    const face = el('dd', null, '?');
    face.setAttribute('aria-hidden', 'true');
    tile.append(el('dt', null, label), face);
    point.append(tile);
    return { tile, face, key };
  });
};

export const endingCue = scores =>
  scores.total >= GOOD_FROM ? 'top' : SOUR_BANDS.includes(scores.band) ? 'burnt' : 'fine';

export const moodOf = scores =>
  scores.total >= CHEER_FROM && !SOUR_BANDS.includes(scores.band) ? 'cheer' : 'wince';

export const createVerdict = ({ refs, display, people, still, flow, nearest, order }) => {
  const hent = byId('hent');
  let run = 0,
    pending = null,
    current = null,
    download = null,
    keyboard = false;

  addEventListener('pointerdown', () => (keyboard = false), { capture: true, passive: true });
  addEventListener('keydown', () => (keyboard = true), { capture: true, passive: true });

  const picture = item => {
    item.picture ??= makeSharePicture({ stage: display.three ? display : null, ...item });
    return item.picture;
  };

  const clearDownload = () => {
    if (download) URL.revokeObjectURL(download);
    download = null;
    hent.hidden = true;
    hent.removeAttribute('href');
  };

  const flip = async ({ tile, face, key }, scores, mine, animate, at = 0) => {
    if (animate) flow.sound.cue('tile', at);
    if (animate && !still) {
      tile.classList.add('vender');
      await wait(220);
      if (mine !== run) return;
    }
    face.textContent = formatScore(scores[key]);
    face.removeAttribute('aria-hidden');
    tile.classList.remove('vender');
    tile.classList.add('vendt');
  };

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
    const item = current;
    if (!item) return;
    picture(item)
      .catch(() => {})
      .then(() => {
        if (item === current) refs.del.disabled = false;
      });
  };

  const play = async (bake, { own, instant }) => {
    const mine = ++run;
    pending?.close();
    pending = null;
    const scores = score(bake),
      text = verdict(bake);
    current = { bake, scores, picture: null };
    clearDownload();
    refs.del.disabled = true;
    refs.besked.textContent = '';
    refs.domEfter.hidden = true;
    refs.efter.hidden = true;
    refs.besked.textContent = '';
    refs.domTekst.textContent = '';
    refs.bagIgen.textContent = own ? 'Bag igen' : 'Bag din egen';
    flow.phase('dom');
    flow.lockScroll(!instant);
    const tiles = buildTiles(refs.point);
    const arrived = display.view('plate', { instant });
    display.show(bake, 'topped', { instant });
    flow.label('topped');
    people?.apprentice(wornHat(), 'hold');
    people?.baker(moodOf(scores));
    if (instant) flow.dawn.jump(1);
    else flow.plateDawn();
    await arrived;
    if (!instant) flow.sound.cue('bell');
    if (instant) {
      for (const item of tiles) await flip(item, scores, mine, false);
      finish(text, mine);
      await fillAfter(scores, mine);
      return;
    }
    await wait(still ? 0 : BEATS.settle);
    for (const [at, item] of tiles.entries()) {
      if (mine !== run) return;
      await flip(item, scores, mine, true, at / (tiles.length - 1));
      await wait(
        still ? 0 : item.key === 'bolle' || item.key === 'smor' ? BEATS.between : BEATS.total,
      );
    }
    if (mine !== run) return;
    flow.sound.cue(endingCue(scores));
    if (own) {
      saveBake(bake);
      flow.ownHash = `#${encodeSeed(bake)}`;
      history.replaceState(null, '', flow.ownHash);
    }
    fillAfter(scores, mine);
    pending = openDialogue({
      speaker: BAKER_NAME,
      text,
      choices: [{ id: 'videre', label: 'Videre' }],
    });
    await pending;
    pending = null;
    finish(text, mine, true);
  };

  const cancel = () => {
    run++;
    pending?.close();
    pending = null;
    current = null;
    clearDownload();
  };

  refs.del.addEventListener('click', async () => {
    const item = current;
    if (!item) return;
    const { message, blob } = await shareResult(item.scores, item.bake, () => picture(item));
    if (item !== current) return;
    refs.besked.textContent = message;
    clearDownload();
    if (blob) {
      download = URL.createObjectURL(blob);
      hent.href = download;
      hent.hidden = false;
    }
  });

  refs.tilBestilling.addEventListener('click', event => {
    refs.bestilling.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
    giveFocus(refs.bestilling, event.detail === 0);
  });

  return { play, cancel };
};
