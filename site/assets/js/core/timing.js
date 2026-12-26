export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Until the browser has painted what was just changed. */
export const twoFrames = () =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
