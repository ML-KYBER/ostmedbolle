const MAX_STEP = 0.05;
const FIRST_STEP = 0.016;

export const createLoop = (canvas, draw) => {
  let frameId = 0;
  let last = 0;
  let lost = false;

  const request = () => {
    frameId = requestAnimationFrame(frame);
  };

  const frame = now => {
    frameId = 0;
    const seconds = Math.min(MAX_STEP, (now - last) / 1000) || FIRST_STEP;
    last = now;
    if (draw(now, seconds)) request();
  };

  const wake = () => {
    if (frameId || lost) return;
    last = performance.now();
    request();
  };

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(frameId);
    frameId = 0;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    wake();
  });

  return wake;
};
