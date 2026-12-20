import { timeAt } from './sun.js';

export const sunClock = { on: false, live: true, day: '', minutes: 0 };

const listeners = new Set();

export const onSunClock = listener => listeners.add(listener);

export const setSunClock = changes => {
  Object.assign(sunClock, changes);
  for (const listener of listeners) listener();
};

export const shownTime = () => (sunClock.on ? timeAt(sunClock.day, sunClock.minutes) : Date.now());
