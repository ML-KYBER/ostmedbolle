import { TRAY_DEPTH } from './oven-travel.js';

const DRAG_FROM = 8;
const HOLD_MS = 240;
const FLICK = 450;
const FAR_IN = 0.55;

export const grabTray = (event, { travel, space, stage, onHold }) => {
  const { tray } = travel;
  const from = tray.out;
  let isDragging = false;
  let speed = 0;
  let last = null;
  const timer = setTimeout(onHold, HOLD_MS);

  return {
    move: ({ clientY, timeStamp }) => {
      const dy = clientY - event.clientY;
      if (!isDragging && Math.abs(dy) > DRAG_FROM) {
        isDragging = true;
        clearTimeout(timer);
        travel.openDoor();
      }
      if (!isDragging) return;
      tray.set(from + dy / space.pixels(TRAY_DEPTH * 100));
      if (last && timeStamp > last.time)
        speed = ((clientY - last.y) / (timeStamp - last.time)) * 1000;
      last = { y: clientY, time: timeStamp };
      stage.wake();
    },
    isPushedIn: () => !isDragging || tray.out < FAR_IN || -speed > FLICK,
    release: () => clearTimeout(timer),
  };
};
