import { wornHat } from '../assets/js/kiosk/hats.js';
import { openBoard } from './cards/board.js';
import { openBook } from './cards/book.js';
import { openBottle } from './cards/bottle.js';
import { openChart } from './cards/chart.js';
import { openPostcard } from './cards/postcard.js';
import { openShop } from './cards/shop.js';
import { openWhatNow } from './cards/what-now.js';
import { dayKey } from './game/daily.js';
import { storyGoal } from './game/goal.js';
import { isNight, setNight } from './game/night.js';
import { placeOf } from './game/places.js';
import { bottlesTaken, freightStep, isDone, sea, setCalm, sixes } from './game/state.js';

export const createCardTable = app => {
  const cards = {
    kort() {
      const sailing = app.where === 'hav';
      return openChart({
        boat: sailing ? { ...app.voyage.at } : null,
        goal: sailing ? app.voyage.goalNow() : storyGoal(placeOf('havn')),
        canCarry: sailing && isDone('storm'),
        onCourse(place) {
          if (app.where === 'hav') app.voyage.courseTo(place);
          else if (place.id !== 'havn') {
            app.planned = place;
            app.quay.sail();
          }
        },
        onCarry: place => app.voyage.carryTo(place),
      });
    },
    tavle: () =>
      openBoard({
        day: dayKey(),
        sixes: sixes(),
        freight: freightStep(dayKey()),
        bottles: bottlesTaken(dayKey()).length,
        onBook: () => openBook(),
        onChart: () => cards.kort(),
      }),
    bog: latest => openBook({ latest }),
    butik: detail => openShop({ stall: Boolean(detail?.stall), sound: app.sound }),
    flaske: visit => openBottle(visit),
    postkort: () => openPostcard({ hat: wornHat() }),
    maal: () =>
      openWhatNow({
        goal: app.voyage.goalNow(),
        calm: sea().calm,
        night: isNight(),
        onNight: setNight,
        onCourse: goal => app.voyage.courseTo(goal),
        onCalm: on => {
          setCalm(on);
          app.voyage.setCalm(on);
        },
      }),
  };
  return (name, detail) => cards[name]?.(detail);
};
