import { openDialogue } from '../../assets/js/town/dialogue.js';
import { cheeseBank } from '../../assets/js/cheese/bank.js';
import { dayKey, freightFor } from '../game/daily.js';
import { NAMES, PAGE, QUAY, SHOP } from '../game/lines.js';
import { isNight } from '../game/night.js';
import { freightStep, isDone, isTold, nextGood, sea, tell } from '../game/state.js';
import { loadSixes } from '../game/sixes.js';

const PORTRAIT = id => ({ sheet: '/havet/art/folk.svg', id });
const GO = { id: 'los', label: QUAY.castOff };
const STAY = { id: 'omkring', label: QUAY.lookAround };

const say = (text, choices, pose = 'kaptajn') =>
  openDialogue({ speaker: NAMES.kaptajn, portrait: PORTRAIT('kaptajn'), text, choices, pose });

export const lineNow = ({ home = false } = {}) => {
  const day = dayKey(),
    good = nextGood(),
    bank = cheeseBank();
  if (isDone('fyr') && good && good.price <= bank && !isTold(`vare-${good.id}`)) {
    tell(`vare-${good.id}`);
    return { text: QUAY.shopWithin(SHOP.goods[good.id][0], bank), choices: [GO, STAY] };
  }
  if (isDone('hvede') && !freightStep(day))
    return {
      text: QUAY.freight(freightFor(day).name),
      choices: [{ id: 'fragt', label: QUAY.freightLoad }, STAY],
    };
  if (isDone('ost') && sea().done.ost.day !== day && tell(`ost-${day}`))
    return { text: QUAY.dailyCheese, choices: [GO, STAY] };
  if (sea().trips > 1 && !isNight() && tell('nat'))
    return { text: QUAY.nightTip, choices: [GO, STAY], sky: true };
  if (isDone('seks')) return { text: QUAY.afterStory, choices: [GO, STAY] };
  return { text: home ? QUAY.home : QUAY.again, choices: [GO, STAY] };
};

export const createCaptain = ({ onPose, onSky }) => {
  let open = null,
    story = false,
    turn = 0;

  const speak = (text, choices, pose) => {
    onPose(pose);
    open = say(text, choices);
    return open;
  };

  const run = async steps => {
    const mine = ++turn,
      answer = await steps(mine);
    if (mine !== turn) return null;
    open = null;
    story = false;
    onPose('kaptajn');
    return answer;
  };

  return {
    get talking() {
      return Boolean(open);
    },
    get telling() {
      return story;
    },

    tellStory() {
      story = true;
      return run(async mine => {
        const { lists, triple } = await loadSixes();
        if (mine !== turn) return null;
        const legend = QUAY.legend({
          bolle: lists.bolle.length,
          smor: lists.smor.length,
          ost: lists.ost.length,
          triple: triple?.navn ?? null,
        });
        const first = await speak(
          `${QUAY.hello[0]} ${legend[0]}`,
          [{ id: 'videre', label: PAGE.tellMe }],
          'kaptajn',
        );
        if (first !== 'videre' || mine !== turn) return 'omkring';
        return (
          (await speak(`${legend[1]} ${QUAY.offer}`, [GO, STAY], 'kaptajn-roert')) ?? 'omkring'
        );
      });
    },

    greet({ home } = {}) {
      const { text, choices, sky } = lineNow({ home });
      if (sky) onSky?.();
      return run(async () => (await speak(text, choices, 'kaptajn-peger')) ?? 'omkring');
    },

    remark(text) {
      return run(async () => (await speak(text, [STAY], 'kaptajn-daase')) ?? 'omkring');
    },

    hush() {
      open?.close('omkring');
    },

    drop() {
      turn++;
      open?.close();
      open = null;
      story = false;
    },
  };
};
