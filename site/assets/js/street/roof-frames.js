export const pct = (value, size) => `${((value / size) * 100).toFixed(3)}%`;

export const soft = frames =>
  frames.map((frame, i) => (i < frames.length - 1 ? { ...frame, easing: 'ease-in-out' } : frame));

export const turn = (...steps) => soft(steps.map(deg => ({ transform: `rotate(${deg}deg)` })));
export const circle = [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }];

export const lift =
  (...steps) =>
  box =>
    soft(steps.map(dy => ({ transform: dy ? `translateY(${pct(dy, box.height)})` : 'none' })));

export const twinkle = soft([
  { transform: 'none', opacity: 1 },
  { transform: 'scale(0.35) rotate(45deg)', opacity: 0.45 },
  { transform: 'none', opacity: 1 },
]);

export const drift = box => [
  { opacity: 1, transform: 'none', easing: 'ease-in' },
  { opacity: 0, transform: `translateY(${pct(-30, box.height)}) scale(1.4)`, offset: 0.62 },
  {
    opacity: 0,
    transform: `translateY(${pct(10, box.height)}) scale(0.5)`,
    offset: 0.63,
    easing: 'ease-out',
  },
  { opacity: 1, transform: 'none' },
];

export const wave = soft([
  { transform: 'none' },
  { transform: 'skewY(-6deg) scaleX(0.9)', offset: 0.35 },
  { transform: 'skewY(4deg) scaleX(0.97)', offset: 0.7 },
  { transform: 'none' },
]);

export const hop = box => [
  { transform: 'none', easing: 'ease-out' },
  { transform: `translateY(${pct(-7, box.height)})`, offset: 0.12, easing: 'ease-in' },
  { transform: 'none', offset: 0.24 },
  { transform: 'none' },
];

export const thump = [
  { transform: 'none' },
  { transform: 'scale(1.12)', offset: 0.16 },
  { transform: 'none' },
];
export const glow = (low = 0.4) => soft([{ opacity: 1 }, { opacity: low }, { opacity: 1 }]);
export const flicker = soft([
  { opacity: 1 },
  { opacity: 0.5, offset: 0.3 },
  { opacity: 0.9, offset: 0.45 },
  { opacity: 0.6, offset: 0.7 },
  { opacity: 1 },
]);

export const pop = box => [
  { opacity: 0, transform: `translateY(${pct(4, box.height)}) scale(0.4)` },
  { opacity: 1, transform: 'none', offset: 0.35 },
  { opacity: 0, transform: `translateY(${pct(-16, box.height)}) scale(1.3)` },
];

export const flap = box =>
  soft([
    { transform: 'none' },
    { transform: `translateY(${pct(-6, box.height)}) scaleX(0.62)` },
    { transform: 'none' },
  ]);

export const notch = soft([
  { transform: 'none' },
  { transform: 'none', offset: 0.35 },
  { transform: 'rotate(5deg)', offset: 0.45 },
  { transform: 'rotate(5deg)', offset: 0.6 },
  { transform: 'rotate(-4deg)', offset: 0.72 },
  { transform: 'rotate(-4deg)', offset: 0.86 },
  { transform: 'none' },
]);

export const hoist = box =>
  soft([
    { transform: 'none' },
    { transform: 'none', offset: 0.2 },
    { transform: `translateY(${pct(-60, box.height)})`, offset: 0.45 },
    { transform: `translateY(${pct(-60, box.height)})`, offset: 0.75 },
    { transform: 'none' },
  ]);

export const slide = shift =>
  soft([
    { transform: 'none' },
    { transform: 'none', offset: 0.15 },
    { transform: `translateX(${shift}%)`, offset: 0.4 },
    { transform: `translateX(${shift}%)`, offset: 0.65 },
    { transform: 'none', offset: 0.9 },
    { transform: 'none' },
  ]);

export const flip = [
  { transform: 'none' },
  { transform: 'none', offset: 0.44 },
  { transform: 'scaleY(0.06)', offset: 0.5 },
  { transform: 'none', offset: 0.56 },
  { transform: 'none' },
];
const WINDOW_X = [0, -20.75, -44.69, -65.44];
const WINDOW_Y = [0, 0.84, 1.66, 2.5];
export const rollDown = (() => {
  const frames = [];
  const lap = 1 / 3;
  for (let l = 0; l < 3; l++) {
    const start = l * lap;
    const at = i => `translate(${WINDOW_X[i]}%, ${WINDOW_Y[i] + l * 10}%) rotate(${i * -150}deg)`;
    frames.push({ offset: start, opacity: 0, transform: at(0) });
    frames.push({ offset: start + 0.03, opacity: 1, transform: at(0), easing: 'ease-in-out' });
    for (let i = 1; i < 4; i++) {
      frames.push({ offset: start + 0.03 + i * 0.07, opacity: 1, transform: at(i) });
      if (i < 3) {
        frames.push({
          offset: start + 0.06 + i * 0.07,
          opacity: 1,
          transform: at(i),
          easing: 'ease-in-out',
        });
      }
    }
    frames.push({ offset: start + 0.3, opacity: 0, transform: at(3) });
  }
  frames.push({ offset: 1, opacity: 0, transform: 'translate(-65.44%, 22.5%) rotate(-450deg)' });
  return frames;
})();
