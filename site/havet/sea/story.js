import { RADIO, STEER } from '../game/lines.js';
import { isDone, isTold, tell } from '../game/state.js';

export const createStory = ({ radio, hud, used }) => {
  let time = 0,
    moved = 0,
    lit = 0;
  const once = (key, run) => {
      if (isTold(key)) return false;
      tell(key);
      run();
      return true;
    },
    coarse = matchMedia('(pointer: coarse)').matches;

  return {
    start() {
      time = moved = 0;
      if (!isTold('styr')) hud.teach(coarse ? 'finger' : 'taster');
    },
    lost() {
      hud.teach(null);
    },
    update(dt, { speed, animal, free }) {
      time += dt;
      moved += Math.abs(speed) * dt;
      if (moved > 26 && isTold('styr')) hud.teach(null);
      if (isDone('fyr')) lit += dt;
      if (radio.talking || !free) return;
      if (time > 0.8 && once('radio-foerst', () => radio.say(RADIO.first))) return;
      if (time > 1.2 && once('styr', () => radio.say(coarse ? STEER.touch : STEER.mouse))) return;
      if (moved > 55 && !isDone('fyr') && once('mod-fyr', () => radio.say(RADIO.toFyr))) return;
      if (
        animal &&
        moved > 90 &&
        once('kig', () => {
          radio.say(STEER.look);
          hud.pulse('kikkert', true);
        })
      )
        return;
      if (
        time > 45 &&
        !used.horn &&
        once('horn', () => {
          radio.say(STEER.horn);
          hud.pulse('horn', true);
        })
      )
        return;
      if (lit > 14 && once('skibe', () => radio.say(RADIO.ships))) return;
      if (
        lit > 26 &&
        once('kort', () => {
          radio.say(STEER.chart);
          hud.pulse('kort', true);
        })
      )
        return;
      if (isDone('smoer') && time > 6) once('smoer', () => radio.say(RADIO.butter));
    },
  };
};
