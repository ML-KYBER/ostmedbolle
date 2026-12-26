import { owns } from '../game/state.js';

const QUIET = { throttle: 0, wheel: 0, aim: null };

export const createControls = voyage => {
  const { ocean, at, hud, sound, onCard, pilot, docking, gull, used } = voyage;
  const { motion, view } = ocean;

  const takeOver = () => {
    pilot.stop();
    voyage.bound = null;
    voyage.carried = false;
    motion.setLimit(1);
    voyage.steering.setLooking(false);
  };

  const horn = () => {
    used.horn = true;
    hud.pulse('horn', false);
    sound.play(owns('horn') ? 'horn-deep' : 'horn');
    const loud = owns('horn') ? 1.5 : 1;
    ocean.rings.add(at.x, at.z, { size: 7 * loud, start: 1.4, life: 1, single: true });
    ocean.rings.add(at.x, at.z, { size: 14 * loud, start: 1.4, life: 1.7, single: true });
    if (voyage.missions.horn()) return;
    voyage.wildlife.horn(owns('horn'));
    voyage.traffic.hail(at);
    if (gull.mode === 'sit') gull.follow();
  };

  const look = () => {
    if (voyage.busy) return;
    hud.pulse('kikkert', false);
    voyage.glasses.toggle();
  };
  const chart = () => {
    hud.pulse('kort', false);
    onCard('kort');
  };
  const names = {
    horn() {
      if (voyage.missions.press(true)) return;
      if (!voyage.busy || voyage.missions.active) horn();
    },
    'horn-op': () => voyage.missions.press(false),
    kikkert: look,
    look,
    kort: chart,
    chart,
    land: () => hud.answer(),
    tap: () => (voyage.offer = null),
  };

  return {
    horn,
    takeOver,
    act(name, detail = {}) {
      if (names[name]) names[name](detail);
      else onCard(name, detail);
    },
    setCourse(spot, then) {
      voyage.offer = null;
      voyage.bound = spot.to ?? spot.id ?? null;
      voyage.steering.setLooking(true);
      pilot.to(spot, () => {
        takeOver();
        then?.();
      });
    },
    read(dt) {
      const { steering, glasses } = voyage;
      if (voyage.helm) return voyage.helm(dt);
      if (voyage.busy || docking.busy) return QUIET;
      const input = steering.read(view.heading);
      if (glasses.on) {
        glasses.update(dt, input);
        return { ...QUIET, throttle: pilot.active ? pilot.steer().throttle * 0.5 : 0 };
      }
      if (!pilot.active) return input;
      const hands = input.throttle > 0.2 && steering.used === 'taster';
      if (hands || input.wheel !== 0) {
        takeOver();
        return input;
      }
      if (steering.dragging) view.turnFree(steering.takeDrag().x * 0.0052);
      return pilot.steer();
    },
  };
};
