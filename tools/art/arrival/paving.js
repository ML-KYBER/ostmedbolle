import * as H from '../sea/hand.js';

const { INK, curve, line, num, oval, seeded, soft, wobble } = H;

const WIDE = 1200;
const HIGH = 640;
const ROW = 80;
const STONE = 300;
const GROUND = 'var(--fortov, #EFE4D2)';
const JOINT = 'var(--kant, #D9CBB4)';

/** A square in front of the gate, laid with the same pale joints as the street. */
const paving = () => {
  const r = seeded(7501);
  const jitter = size => (r() - 0.5) * size;
  const rows = Array.from({ length: HIGH / ROW }, (_row, i) => {
    const y = i * ROW + 6;
    const shift = (i % 2) * (STONE / 2);
    return Array.from({ length: WIDE / STONE }, (_stone, k) => {
      const x = k * STONE + shift + 30 + jitter(70);
      const long = 120 + r() * 100;
      const bed = `M${num(x)},${num(y + jitter(5))}q${num(long / 2)},${num(jitter(6))} ${num(long)},${num(jitter(4))}`;
      const joint = `M${num(x + long * (0.3 + r() * 0.5))},${num(y + 13)}l${num(jitter(5))},${num(ROW - 40 + jitter(16))}`;
      return r() < 0.82 ? bed + joint : bed;
    }).join('');
  });
  return line(rows.join(''), 4.4, JOINT);
};

const MIDDLE = [230, 78];

const ring = (r, a, b) => curve(wobble(oval(...MIDDLE, a, b, 34), r, 1.2));

/** A bun laid in coloured stones, worn by everybody who has walked over it. */
const mosaic = () => {
  const r = seeded(7517);
  const [x, y] = MIDDLE;
  const spokes = Array.from({ length: 44 }, (_spoke, i) => {
    const angle = (i / 44) * Math.PI * 2;
    const at = (a, b) => `${num(x + Math.cos(angle) * a)},${num(y + Math.sin(angle) * b)}`;
    return `M${at(196, 62)}L${at(222, 72)}`;
  }).join('');
  const dome = `M${x - 108},${y + 2}C${x - 104},${y - 34} ${x - 52},${y - 46} ${x},${y - 46}S${x + 104},${y - 34} ${x + 108},${y + 2}Q${x},${y + 9} ${x - 108},${y + 2}Z`;
  const cheese = `M${x - 118},${y + 4}Q${x},${y + 14} ${x + 118},${y + 4}L${x + 112},${y + 15}Q${x + 62},${y + 15} ${x + 50},${y + 29}Q${x + 38},${y + 17} ${x - 24},${y + 18}Q${x - 44},${y + 30} ${x - 58},${y + 17}Q${x - 90},${y + 17} ${x - 112},${y + 13}Z`;
  const base = `M${x - 104},${y + 20}Q${x},${y + 32} ${x + 104},${y + 20}Q${x + 98},${y + 44} ${x},${y + 46}Q${x - 98},${y + 44} ${x - 104},${y + 20}Z`;
  const pieces = `M${x - 70},${y - 32}L${x - 52},${y + 4}M${x - 26},${y - 44}L${x - 18},${y + 6}M${x + 20},${y - 45}L${x + 16},${y + 6}M${x + 66},${y - 34}L${x + 50},${y + 4}M${x - 96},${y - 14}Q${x},${y - 24} ${x + 96},${y - 14}`;
  return (
    soft(ring(r, 226, 74), JOINT) +
    line(spokes, 5, GROUND) +
    soft(ring(r, 194, 61), GROUND) +
    line(ring(r, 182, 56), 4, JOINT) +
    soft(dome, 'var(--mosaik-skorpe, #E9BE86)') +
    line(pieces, 3, GROUND) +
    soft(base, 'var(--mosaik-skorpe, #E9BE86)') +
    soft(cheese, 'var(--mosaik-ost, #F5CD7C)') +
    line(`${dome}${cheese}${base}`, 2.6, INK, { opacity: '.18' })
  );
};

export default [
  ['fliser', `0 0 ${WIDE} ${HIGH}`, paving, false],
  ['mosaik', '0 0 460 156', mosaic, false],
];
