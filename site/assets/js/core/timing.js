export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Waits until the browser has painted what was just changed. */
export const twoFrames = () =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
