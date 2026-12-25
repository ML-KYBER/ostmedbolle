import { createDoor } from './oven-door.js';
import { createTray } from './oven-tray.js';

export const TRAY_DEPTH = 1.05;
const HINGE = { x: 576, y: 508 };
const SLIDE_SECONDS = 0.3;
const DOOR_SECONDS = 0.2;
const OUT_SECONDS = 0.38;
const BACK_SECONDS = OUT_SECONDS * 0.6;

export const createTravel = (stage, space, motion, cue) => {
  const door = createDoor(stage, space.world(HINGE.x, HINGE.y));
  const tray = createTray(stage, motion, TRAY_DEPTH);
  let place = 'out';
  let stopMoving = null;

  const halt = () => {
    stopMoving?.();
    stopMoving = null;
  };

  const depart = () => {
    halt();
    place = 'busy';
  };

  const arrive = (at, cueName, done) => {
    stopMoving = null;
    place = at;
    cue(cueName, 1);
    done();
  };

  return {
    tray,
    get place() {
      return place;
    },
    halt,
    depart,
    openDoor: () => door.set(1),
    sitOut: () => {
      door.set(1);
      tray.set(1);
    },
    enter: done => {
      cue('tray-in', 1);
      stopMoving = tray.glideTo(0, SLIDE_SECONDS, () => {
        stopMoving = motion.tween(DOOR_SECONDS, part => door.set(1 - part), {
          done: () => arrive('in', 'door-close', done),
        });
      });
    },
    leave: done => {
      depart();
      cue('door-open', 1);
      stopMoving = motion.tween(DOOR_SECONDS, part => door.set(part), {
        done: () => {
          stopMoving = tray.glideTo(1, OUT_SECONDS, () => arrive('out', 'tray-out', done));
        },
      });
    },
    slideBack: () => {
      stopMoving = tray.glideTo(1, BACK_SECONDS);
    },
    dispose: () => {
      door.dispose();
      tray.restore();
    },
  };
};
