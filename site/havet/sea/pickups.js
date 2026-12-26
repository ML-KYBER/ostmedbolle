import { dayKey } from '../game/daily.js';
import { FACTS } from '../game/facts.js';
import { BOOK, RADIO } from '../game/lines.js';
import { logAnimal, sea, takeBottle, takeSlice, tell } from '../game/state.js';

export const createPickups = voyage => {
  const { hud, sound, radio, gull, onCard } = voyage;

  const cheer = count => {
    hud.pop(count);
    voyage.help.event();
    voyage.director.calm();
  };

  const kinds = {
    skive() {
      takeSlice(false);
      sound.play('ost');
      cheer(1);
    },
    hjul() {
      takeSlice(true);
      sound.play('hjul');
      cheer(5);
      if (gull.mode === 'kreds') gull.follow();
      if (tell('hjul')) radio.say(RADIO.wheel);
    },
    flaske({ bottle }) {
      const gain = takeBottle(dayKey(), bottle.index);
      sound.play('flaske');
      if (gain) cheer(gain);
      onCard('flaske', bottle.visit);
    },
    and() {
      sound.play('and');
      if (tell('and')) radio.say(RADIO.duck);
      voyage.help.event();
    },
    boeje(thing) {
      sound.play(thing.kind === 'klokke' ? 'klokke' : 'stoed');
    },
  };

  return {
    cheer,
    pick(kind, thing) {
      kinds[kind]?.(thing);
      voyage.missions.pick(kind, thing);
    },
    logged(one) {
      const taken = voyage.missions.seen(one);
      const gain = logAnimal(one.id);
      if (taken && !gain) return;
      sound.play('dyr');
      hud.note(BOOK.new(FACTS[one.id].name), ['ting', `dyr-${one.id}`], gain);
      if (gain) cheer(gain);
      if (sea().animals.length === Object.keys(FACTS).length && tell('bog')) radio.say(BOOK.full);
      hud.pulse('kikkert', false);
    },
  };
};
