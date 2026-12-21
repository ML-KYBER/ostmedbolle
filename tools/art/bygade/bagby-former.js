'use strict';

const HEIGHT = 860;
const SPAN = 1280;
const PARTS = 6;

module.exports = kit => {
  const { num, seeded, curve, wobble, oval, blob } = kit;
  const random = seeded(4099);
  const parts = Array.from({ length: PARTS }, () => ({
    wall: [],
    roof: [],
    lines: [],
    thin: [],
    front: [],
    glass: [],
    pane: '',
    lit: '',
  }));
  const partAt = x => parts[Math.max(0, Math.min(PARTS - 1, Math.floor(x / SPAN)))];
  const shift = x => Math.max(0, Math.min(PARTS - 1, Math.floor(x / SPAN))) * SPAN;
  const centre = points => points.reduce((sum, [x]) => sum + x, 0) / points.length;

  const rough = (corners, radius, amount) => {
    const jig = () => (random() - 0.5) * 2 * amount;
    const points = corners.map(([x, y]) => [x + jig(), y + jig()]);
    const count = points.length;
    const spot = ([x, y]) => `${Math.round(x)},${Math.round(y)}`;
    const toward = (from, to) => {
      const span = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
      const share = Math.min(radius, span / 2.2) / span;
      return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
    };
    let d = '';
    for (let i = 0; i < count; i++) {
      const at = points[i];
      const next = points[(i + 1) % count];
      d += `${i ? 'L' : 'M'}${spot(toward(at, points[(i + count - 1) % count]))}Q${spot(at)} ${spot(toward(at, next))}`;
      if (Math.hypot(next[0] - at[0], next[1] - at[1]) > 120)
        d += `L${spot([(at[0] + next[0]) / 2 + jig() * 0.8, (at[1] + next[1]) / 2 + jig() * 0.8])}`;
    }
    return `${d}Z`;
  };
  const fill = (group, points, radius = 7, amount = 1.5) => {
    const at = centre(points);
    partAt(at)[group].push(
      rough(
        points.map(([x, h]) => [x - shift(at), HEIGHT - h]),
        radius,
        amount,
      ),
    );
  };
  const stroke = (group, points, close = false) => {
    const at = centre(points);
    partAt(at)[group].push(
      `M${points.map(([x, h]) => `${num(x - shift(at))},${num(HEIGHT - h)}`).join('L')}${close ? 'Z' : ''}`,
    );
  };
  const round = (group, x, h, rx, ry, bumps = 0) => {
    const cx = x - shift(x);
    partAt(x)[group].push(
      bumps
        ? blob(cx, HEIGHT - h, rx, ry, bumps, random, 2)
        : curve(wobble(oval(cx, HEIGHT - h, rx, ry, 16), random, 1.4)),
    );
  };
  const pane = (x, h, w = 13, tall = 21, glow = 0.3) => {
    const part = partAt(x);
    const d = `M${num(x - shift(x))},${num(HEIGHT - h)}h${w}v${-tall}h${-w}z`;
    if (random() < glow) part.lit += d;
    else part.pane += d;
  };
  const panes = (x, w, from, to, { pitch = 46, storey = 62, keep = 0.72, glow = 0.3 } = {}) => {
    const count = Math.max(1, Math.floor((w - 22) / pitch));
    const start = x + (w - (count - 1) * pitch - 13) / 2;
    for (let h = to - 44; h >= from; h -= storey)
      for (let i = 0; i < count; i++) if (random() < keep) pane(start + i * pitch, h, 13, 21, glow);
  };
  const chimney = (x, h, tall = 34, w = 18) =>
    fill('roof', [
      [x, h - 8],
      [x, h + tall],
      [x + w, h + tall],
      [x + w, h - 8],
    ]);
  const edge = (x, h) =>
    stroke('thin', [
      [x, 60],
      [x, h - 6],
    ]);
  const body = (x, w, h) =>
    fill('wall', [
      [x, -20],
      [x, h],
      [x + w, h],
      [x + w, -20],
    ]);

  const saddle = (x, w, h, { rise = 78, stacks = [0.24], dormers = 0 } = {}) => {
    body(x, w, h);
    edge(x + w, h);
    fill('roof', [
      [x - 8, h - 4],
      [x + 14, h + rise],
      [x + w - 14, h + rise],
      [x + w + 8, h - 4],
    ]);
    stacks.forEach(t => chimney(x + w * t, h + rise));
    for (let i = 0; i < dormers; i++) {
      const at = x + (w * (i + 1)) / (dormers + 1) - 14;
      fill('front', [
        [at, h + 8],
        [at, h + 44],
        [at + 28, h + 44],
        [at + 28, h + 8],
      ]);
      pane(at + 8, h + 14, 12, 18);
    }
    panes(x, w, 130, h);
  };

  const gable = (x, w, h, { pitch = 0.46, hoist = false } = {}) => {
    const top = h + (w / 2) * pitch * 2;
    fill('wall', [
      [x, -20],
      [x, h],
      [x + w / 2, top],
      [x + w, h],
      [x + w, -20],
    ]);
    edge(x + w, h);
    stroke('lines', [
      [x - 6, h - 6],
      [x + w / 2, top + 4],
      [x + w + 6, h - 6],
    ]);
    if (hoist) {
      stroke('lines', [
        [x + w / 2, top - 6],
        [x + w / 2 + 34, top - 6],
      ]);
      stroke('thin', [
        [x + w / 2 + 28, top - 8],
        [x + w / 2 + 28, top - 44],
      ]);
      for (let level = h - 26; level > 140; level -= 62) {
        const part = partAt(x + w / 2);
        part.pane += `M${num(x + w / 2 - 9 - shift(x + w / 2))},${num(HEIGHT - level)}h18v-30a9,9 0 0 0 -18,0z`;
      }
      panes(x, w / 2 - 16, 130, h, { pitch: 38 });
      panes(x + w / 2 + 16, w / 2 - 16, 130, h, { pitch: 38 });
    } else {
      pane(x + w / 2 - 7, h + (top - h) * 0.3, 13, 21);
      panes(x, w, 130, h);
    }
  };

  const stepped = (x, w, h, steps = 4) => {
    const points = [[x, -20]];
    const tread = w / (steps * 2 + 1);
    for (let i = 0; i <= steps; i++)
      points.push([x + tread * i, h + i * 30], [x + tread * (i + 1), h + i * 30]);
    for (let i = steps - 1; i >= 0; i--)
      points.push([x + w - tread * (i + 1), h + i * 30], [x + w - tread * i, h + i * 30]);
    points.push([x + w, -20]);
    fill('wall', points, 3, 1);
    edge(x + w, h);
    for (let i = 0; i <= steps; i++) {
      stroke('thin', [
        [x + tread * i - 3, h + i * 30 + 3],
        [x + tread * (i + 1) + 3, h + i * 30 + 3],
      ]);
      if (i < steps)
        stroke('thin', [
          [x + w - tread * (i + 1) - 3, h + i * 30 + 3],
          [x + w - tread * i + 3, h + i * 30 + 3],
        ]);
    }
    pane(x + w / 2 - 7, h + 46, 13, 21);
    panes(x, w, 130, h + 10);
  };

  const mansard = (x, w, h, { stacks = [0.2, 0.74] } = {}) => {
    body(x, w, h);
    edge(x + w, h);
    fill('roof', [
      [x - 8, h - 4],
      [x + 6, h + 62],
      [x + 26, h + 84],
      [x + w - 26, h + 84],
      [x + w - 6, h + 62],
      [x + w + 8, h - 4],
    ]);
    stacks.forEach(t => chimney(x + w * t, h + 84, 30));
    const count = Math.max(2, Math.floor(w / 62));
    for (let i = 0; i < count; i++) {
      const at = x + (w * (i + 0.5)) / count - 13;
      fill('front', [
        [at, h + 6],
        [at, h + 42],
        [at + 26, h + 42],
        [at + 26, h + 6],
      ]);
      pane(at + 7, h + 12, 12, 18);
    }
    panes(x, w, 130, h);
  };

  const flat = (x, w, h, { tank = false } = {}) => {
    body(x, w, h);
    edge(x + w, h);
    fill('roof', [
      [x - 7, h - 12],
      [x - 7, h + 6],
      [x + w + 7, h + 6],
      [x + w + 7, h - 12],
    ]);
    chimney(x + w * 0.16, h + 10, 26, 16);
    if (tank) {
      stroke('thin', [
        [x + w * 0.58, h + 4],
        [x + w * 0.58, h + 30],
      ]);
      stroke('thin', [
        [x + w * 0.78, h + 4],
        [x + w * 0.78, h + 30],
      ]);
      round('roof', x + w * 0.68, h + 48, 32, 22);
    }
    panes(x, w, 130, h - 12);
  };

  const trees = (x, sizes) =>
    sizes.forEach(([dx, h, rx], i) => {
      stroke('lines', [
        [x + dx, 40],
        [x + dx, h - rx * 0.5],
      ]);
      round('roof', x + dx, h - rx * 0.2, rx, rx * 0.92, 5 + (i % 3));
    });

  return {
    parts,
    fill,
    stroke,
    round,
    pane,
    panes,
    edge,
    body,
    saddle,
    gable,
    stepped,
    mansard,
    flat,
    trees,
  };
};
