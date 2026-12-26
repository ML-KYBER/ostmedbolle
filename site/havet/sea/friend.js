import { RADIO } from '../game/lines.js';
import { distance } from '../game/places.js';
import { isDone, tell } from '../game/state.js';
import { createBeast } from './beast.js';
import { createCarry } from './carry.js';

export const createFriend = voyage => {
  const { ocean, at, places, radio } = voyage;
  const home = places.get('storm');
  const carry = createCarry(voyage);
  let beast = null;
  let visiting = false;

  const wave = away => {
    if (away < 120) voyage.beast();
    if (!beast || beast.busy) return;
    const turn = Math.atan2(at.x - home.x, at.z - home.z) + 0.7;
    beast.show(
      { x: home.x + Math.sin(turn) * 25, z: home.z + Math.cos(turn) * 25 },
      away < 90 ? 0.92 : 0,
      'glad',
    );
    if (visiting && away < 62 && tell('ven')) radio.say(RADIO.krakenFriend);
  };

  return {
    beast: () => (beast ??= createBeast({ ocean })),
    update(dt, time) {
      const away = distance(home, at);
      if (away > 130) visiting = isDone('storm');
      if (isDone('storm') && !voyage.missions.active && !voyage.carried) wave(away);
      if (voyage.carried) carry.update(dt, time);
      else if (carry.holding) carry.letGo();
      beast?.update(dt, time);
    },
  };
};
