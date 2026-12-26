import {
  CREAM,
  FONDUE_HOT,
  GOLD,
  HAZARD,
  INK,
  curve,
  dot,
  line,
  num,
  oval,
  rim,
  shape,
} from './paint.js';

const wingPath = (side, tipY) => {
  const cx = 55;
  const shoulder = [cx + side * 9, 32];
  const tip = [cx + side * 44, tipY];
  const root = [cx + side * 10, 47];
  const along = t => [tip[0] + (root[0] - tip[0]) * t, tip[1] + (root[1] - tip[1]) * t + 4];
  const b1 = along(0.34);
  const b2 = along(0.67);
  const dip = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 7];
  const arch = [cx + side * 32, Math.min(32, tipY) - 6 + (tipY > 32 ? 4 : 0)];
  const p = ([x, y]) => `${num(x)},${num(y)}`;
  return `M${p(shoulder)}Q${p(arch)} ${p(tip)}Q${p(dip(tip, b1))} ${p(b1)}Q${p(dip(b1, b2))} ${p(b2)}Q${p(dip(b2, root))} ${p(root)}Z`;
};

const batFrame = tipY => {
  const fingers = side => {
    const cx = 55;
    return `M${cx + side * 10},36L${cx + side * 30},${num(40 + (tipY - 32) * 0.45)}M${cx + side * 10},38L${cx + side * 42},${num(38 + (tipY - 32) * 0.75)}`;
  };
  return (
    `<g transform="rotate(-6 55 38)">` +
    rim(wingPath(-1, tipY), 3) +
    rim(wingPath(1, tipY), 3) +
    rim('M44,22L46,8L52,18Z', 2.4) +
    rim('M66,22L64,8L58,18Z', 2.4) +
    rim(curve(oval(55, 42, 12, 15, 16)), 3) +
    rim(curve(oval(55, 26, 12.5, 11, 16)), 3) +
    shape(wingPath(-1, tipY), HAZARD.wing, 3) +
    shape(wingPath(1, tipY), HAZARD.wing, 3) +
    line(fingers(-1) + fingers(1), 1.8, INK, { opacity: '.55' }) +
    shape('M44,22L46,8L52,18Z', HAZARD.body, 2.4) +
    shape('M66,22L64,8L58,18Z', HAZARD.body, 2.4) +
    shape(curve(oval(55, 42, 12, 15, 16)), HAZARD.body, 3) +
    shape(curve(oval(55, 26, 12.5, 11, 16)), HAZARD.body, 3) +
    dot(49, 25, 4.4, FONDUE_HOT) +
    dot(61, 25, 4.4, FONDUE_HOT) +
    dot(47.6, 25, 1.8, GOLD.cream) +
    dot(59.6, 25, 1.8, GOLD.cream) +
    shape('M50,31L52.5,37L55,31Z', CREAM, 1.4) +
    shape('M55,31L57.5,37L60,31Z', CREAM, 1.4) +
    line('M49,50Q55,54 61,50', 1.8, INK, { opacity: '.5' }) +
    `</g>`
  );
};

export const bats = [16, 32, 56].map((tipY, i) => ({
  name: `flagermus-${i + 1}`,
  w: 1.1,
  h: 0.7,
  draw: () => batFrame(tipY),
}));
