import { openDialogue } from '../../assets/js/town/dialogue.js';
import { cheeseBank } from '../../assets/js/cheese/bank.js';
import { dayKey, freightFor } from '../game/daily.js';
import { NAMES, QUAY, SHOP } from '../game/lines.js';
import { isNight } from '../game/night.js';
import { freightStep, isDone, isTold, nextGood, sea, tell } from '../game/state.js';
import { loadSixes } from '../game/sixes.js';

const PATIENCE = 3000;
const PORTRAIT = { sheet: '/havet/art/folk.svg', id: 'kaptajn' };
const GO = { id: 'los', label: QUAY.castOff };
const STAY = { id: 'omkring', label: QUAY.lookAround };

const say = (text, choices) =>
  openDialogue({ speaker: NAMES.kaptajn, portrait: PORTRAIT, text, choices });

const shopWithin = () => {
  const good = nextGood();
  const bank = cheeseBank();
  if (!isDone('fyr') || !good || good.price > bank || isTold(`vare-${good.id}`)) return null;
  const text = QUAY.shopWithin(SHOP.goods[good.id][0], bank);
  return { once: `vare-${good.id}`, short: QUAY.news.shop, text, choices: [GO, STAY] };
};

const freightWaiting = today => {
  if (!isDone('hvede') || freightStep(today)) return null;
  const load = { id: 'fragt', label: QUAY.freightLoad };
  const text = QUAY.freight(freightFor(today).name);
  return { short: QUAY.news.freight, text, choices: [load, STAY] };
};

const dailyCheese = today => {
  const once = `ost-${today}`;
  if (!isDone('ost') || sea().done.ost.day === today || isTold(once)) return null;
  return { once, short: QUAY.news.cheese, text: QUAY.dailyCheese, choices: [GO, STAY] };
};

const nightTip = () =>
  sea().trips > 1 && !isNight() && !isTold('nat')
    ? { once: 'nat', short: QUAY.news.night, text: QUAY.nightTip, choices: [GO, STAY], sky: true }
    : null;

const welcome = home =>
  home && !isDone('seks') ? { short: QUAY.news.home, text: QUAY.home, choices: [GO, STAY] } : null;

const newsNow = home => {
  const today = dayKey();
  return shopWithin() ?? freightWaiting(today) ?? dailyCheese(today) ?? nightTip() ?? welcome(home);
};

const plainLine = () => ({
  text: isDone('seks') ? QUAY.afterStory : QUAY.again,
  choices: [GO, STAY],
});

/** The few words above his head when he has something to tell. */
export const newsFor = home => (sea().met ? (newsNow(home)?.short ?? '') : '');

const legendOf = ({ visits, lists, triple }) =>
  visits.length
    ? QUAY.legend({
        bolle: lists.bolle.length,
        smor: lists.smor.length,
        ost: lists.ost.length,
        triple: triple?.navn ?? null,
      })
    : QUAY.legendWithoutNumbers;

export const createCaptain = ({ onPose, onSpeak, onSky }) => {
  let open = null;
  let turn = 0;
  let stopWaiting = null;

  const speak = (text, choices, pose) => {
    onPose(pose);
    onSpeak();
    open = say(text, choices);
    return open;
  };

  const run = async steps => {
    const mine = ++turn;
    const answer = await steps(mine);
    if (mine !== turn) return null;
    open = null;
    onPose('kaptajn');
    return answer;
  };

  return {
    get talking() {
      return Boolean(open);
    },

    tellStory() {
      return run(async mine => {
        const legend = loadSixes().then(legendOf);
        const patience = new Promise(resolve =>
          setTimeout(resolve, PATIENCE, QUAY.legendWithoutNumbers),
        );
        const dropped = new Promise(resolve => (stopWaiting = resolve));
        const turnsPage = async (text, pose, label) =>
          (await speak(text, [{ id: 'videre', label }], pose)) === 'videre' && mine === turn;
        if (!(await turnsPage(QUAY.hello, 'kaptajn', QUAY.whatHappened))) return 'omkring';
        const text = await Promise.race([legend, patience, dropped]);
        if (mine !== turn) return null;
        if (!(await turnsPage(text, 'kaptajn-roert', QUAY.whatNow))) return 'omkring';
        return (await speak(QUAY.offer, [GO, STAY], 'kaptajn-peger')) ?? 'omkring';
      });
    },

    greet({ home }) {
      const { text, choices, sky, once } = newsNow(home) ?? plainLine();
      if (once) tell(once);
      if (sky) onSky?.();
      return run(async () => (await speak(text, choices, 'kaptajn-peger')) ?? 'omkring');
    },

    remark(text) {
      return run(async () => (await speak(text, [STAY], 'kaptajn-daase')) ?? 'omkring');
    },

    drop() {
      turn++;
      open?.close();
      open = null;
      stopWaiting?.();
    },
  };
};
