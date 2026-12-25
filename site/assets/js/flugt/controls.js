import { queueInput } from '../games/run.js';

const JUMP_KEYS = [' ', 'ArrowUp', 'w'];
const DIVE_KEYS = ['ArrowDown', 's'];
const SWIPE = 26;

export const createControls = leaving => {
  const pointers = new Set();
  const keys = new Set();
  const swipes = new Map();
  let diver = null;

  const press = () => {
    if (!leaving()) queueInput('d');
  };
  const release = () => {
    if (!pointers.size && !keys.size) queueInput('e');
  };
  const letGo = () => {
    pointers.clear();
    keys.clear();
  };

  return {
    letGo,
    forget() {
      letGo();
      swipes.clear();
      diver = null;
    },
    down({ pointerId, clientY }) {
      pointers.add(pointerId);
      swipes.set(pointerId, clientY);
      press();
    },
    move({ pointerId, clientY }) {
      const from = swipes.get(pointerId);
      if (from === undefined || diver !== null || clientY - from < SWIPE) return;
      diver = pointerId;
      queueInput('s');
    },
    up({ pointerId }) {
      swipes.delete(pointerId);
      if (diver === pointerId) {
        diver = null;
        queueInput('t');
      }
      if (pointers.delete(pointerId)) release();
    },
    key(key, down) {
      if (DIVE_KEYS.includes(key)) queueInput(down ? 's' : 't');
      if (!JUMP_KEYS.includes(key)) return;
      if (down) {
        keys.add(key);
        press();
      } else if (keys.delete(key)) release();
    },
  };
};
