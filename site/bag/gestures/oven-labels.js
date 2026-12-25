import { DIAL } from '../stage/set-plan.js';
import { createReadout } from './readout.js';

export const GLASS_AT = { x: 576, y: 442 };

const LINGER = 1500;

export const createOvenLabels = space => {
  const heat = createReadout(space, 'varme');
  const minutes = createReadout(space, 'tid');
  let linger = 0;

  const place = () => {
    heat.place();
    minutes.place();
  };
  addEventListener('resize', place);

  const hold = () => clearTimeout(linger);

  const hideMinutesAfter = milliseconds => {
    linger = setTimeout(minutes.hide, milliseconds);
  };

  return {
    heat: temp => heat.show(`${temp} °C`, DIAL.x - 2, DIAL.y + 52),
    minutes: (count, isPassing) => {
      minutes.show(`${count} min.`, GLASS_AT.x, 346);
      hold();
      if (!isPassing) hideMinutesAfter(LINGER);
    },
    hold,
    letGo: () => hideMinutesAfter(LINGER + 600),
    dispose: () => {
      removeEventListener('resize', place);
      hold();
      heat.dispose();
      minutes.dispose();
    },
  };
};
