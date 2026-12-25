import { openDialogue } from '../../assets/js/town/dialogue.js';
import { giveFocus } from '../../assets/js/core/quiet-focus.js';
import { wornHat } from '../../assets/js/kiosk/hats.js';
import { HAT_LINES } from '../baker/lines.js';
import { BAKER_NAME } from '../flow.js';
import { keepRoomForBox } from './opening-room.js';
import { renderOrderName } from '../order.js';
import { storedBake } from '../store.js';

export const OPENING_LINE =
  'Klokken er fem. Anmelderne kommer klokken syv. Bag den bolle, du selv ville give seks.';

const HAT_DELAY_MS = 1500;

export const createOpening = ({ refs, display, people, flow, order }) => {
  let run = 0,
    pending = null,
    hatTimer = 0,
    resumable = null;

  const showOrder = async () => {
    const today = await order;
    if (today) renderOrderName(refs.bestillingAaben, today);
  };

  const cancel = () => {
    run++;
    clearTimeout(hatTimer);
    pending?.close();
    pending = null;
  };

  const show = async () => {
    cancel();
    const mine = run;
    flow.reset();
    flow.phase('aaben');
    refs.start.hidden = true;
    refs.videre.hidden = true;
    refs.efter.hidden = true;
    const saved = storedBake();
    display.view('table', { instant: true });
    people?.baker('point');
    people?.apprentice(wornHat(), 'idle');
    refs.bestillingAaben.replaceChildren();
    showOrder();
    pending = openDialogue({
      speaker: BAKER_NAME,
      text: OPENING_LINE,
      choices: [
        { id: 'start', label: 'Start' },
        ...(saved ? [{ id: 'bag-videre', label: 'Bag videre' }] : []),
      ],
    });
    const hat = wornHat();
    if (hat) hatTimer = setTimeout(() => flow.voice.say(HAT_LINES[hat]), HAT_DELAY_MS);
    const answer = await pending;
    clearTimeout(hatTimer);
    if (mine !== run) return;
    pending = null;
    if (answer === 'start') flow.enter(0);
    else if (answer === 'bag-videre') flow.resume(saved);
    else {
      refs.start.hidden = false;
      refs.videre.hidden = !saved;
      resumable = saved;
      giveFocus(refs.start, true);
    }
  };

  keepRoomForBox(refs.root);

  refs.start.addEventListener('click', () => {
    refs.start.hidden = true;
    refs.videre.hidden = true;
    flow.enter(0);
  });

  refs.videre.addEventListener('click', () => {
    refs.start.hidden = true;
    refs.videre.hidden = true;
    flow.resume(resumable);
  });

  return { show, cancel };
};
