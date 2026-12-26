const HOLES = {
  e: [250, 1700, 150],
  a: [640, 1530, 135],
  b: [1060, 1700, 165],
  c: [960, 1230, 150],
  d: [590, 1010, 130],
  f: [1420, 1430, 145],
  g: [1480, 1890, 150],
  k: [1080, 2130, 130],
  h: [1890, 1760, 140],
  i: [2260, 2010, 165],
  j: [1370, 950, 160],
  l: [1820, 640, 145],
  m: [2370, 630, 145],
  H: [2160, 1250, 350],
};

const TUNNELS = [
  ['e', 'a', -26],
  ['a', 'b', 30],
  ['a', 'c', -40],
  ['c', 'd', 24],
  ['c', 'j', 34],
  ['b', 'f', -30],
  ['b', 'g', 26],
  ['g', 'k', -28],
  ['g', 'h', -34],
  ['h', 'i', 30],
  ['f', 'j', 44],
  ['j', 'l', -40],
  ['l', 'm', -46],
  ['m', 'H', -60],
];

export const HEART = { x: 2160, y: 1250, r: 350 };
export const FLOOR = 1830;
export const START = [-210, 1788];
const DOOR = [-40, 1770];
export const CHEESE = [
  [540, 960],
  [610, 1040],
  [660, 950],
  [2200, 1960],
  [2310, 2050],
  [2340, 1940],
];
export const SCRATCH = [1080, 2110];
export const EYES = [
  [1255, 1290],
  [2060, 1665],
  [1560, 760],
];
export const SLIDE = [
  [2160, 1250],
  [2150, 1440],
  [2220, 1610],
  [2420, 1690],
  [2610, 1620],
  [2780, 1540],
  [2950, 1570],
  [3080, 1640],
  [3230, 1670],
];
export const HILL =
  'M-20 3600V1840C-40 1500 90 1180 330 860C560 470 1250 270 1900 280C2600 290 2960 600 3080 1000C3170 1300 3200 1600 3190 1840V3600Z';

const TUBE = 62;
const BODY = 32;
const circles = Object.values(HOLES).map(([x, y, r]) => ({ x0: x, y0: y, x1: x, y1: y, r }));

const bend = ([ax, ay], [bx, by], off, pieces = 16) => {
  const long = Math.hypot(bx - ax, by - ay);
  const mx = (ax + bx) / 2 - ((by - ay) / long) * off * 2;
  const my = (ay + by) / 2 + ((bx - ax) / long) * off * 2;
  return Array.from({ length: pieces + 1 }, (_, index) => {
    const t = index / pieces;
    const s = 1 - t;
    return [s * s * ax + 2 * s * t * mx + t * t * bx, s * s * ay + 2 * s * t * my + t * t * by];
  });
};

const capsules = (points, r) =>
  points
    .slice(1)
    .map(([x1, y1], index) => ({ x0: points[index][0], y0: points[index][1], x1, y1, r }));

const LINES = TUNNELS.map(([from, to, off]) => ({
  from,
  to,
  points: bend(HOLES[from], HOLES[to], off),
}));
const mouth = { x0: DOOR[0], y0: DOOR[1], x1: HOLES.e[0], y1: HOLES.e[1], r: 70 };
export const CAVE = [...circles, mouth, ...LINES.flatMap(({ points }) => capsules(points, TUBE))];
export const CHUTE = capsules(SLIDE, 62);
const OUTSIDE = { x0: -300, y0: 1788, x1: DOOR[0], y1: 1782, r: BODY + 8 };
const WALK = [...CAVE, OUTSIDE];

const depth = ({ x0, y0, x1, y1, r }, x, y) => {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const long = dx * dx + dy * dy;
  const t = long ? Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / long)) : 0;
  const cx = x0 + dx * t;
  const cy = y0 + dy * t;
  const away = Math.hypot(x - cx, y - cy);
  return { room: r - away, cx, cy, away, r };
};

export const keepInside = (x, y) => {
  let best = null;
  for (const shape of WALK) {
    const at = depth(shape, x, y);
    if (!best || at.room > best.room) best = at;
    if (best.room >= BODY) return [x, y, false];
  }
  const k = (best.r - BODY) / Math.max(1, best.away);
  return [best.cx + (x - best.cx) * k, best.cy + (y - best.cy) * k, true];
};

const circled = (path, x, y, r) => {
  path.moveTo(x + r, y);
  path.arc(x, y, r, 0, Math.PI * 2);
};

export const solidPath = shapes => {
  const path = new Path2D();
  for (const { x0, y0, x1, y1, r } of shapes) {
    if (x0 === x1 && y0 === y1) {
      circled(path, x0, y0, r);
      continue;
    }
    const a = Math.atan2(y1 - y0, x1 - x0);
    path.moveTo(x1 + Math.cos(a - Math.PI / 2) * r, y1 + Math.sin(a - Math.PI / 2) * r);
    path.arc(x1, y1, r, a - Math.PI / 2, a + Math.PI / 2);
    path.arc(x0, y0, r, a + Math.PI / 2, a + Math.PI * 1.5);
    path.closePath();
  }
  return path;
};

const rim = ({ x0, y0, x1, y1, r }) => {
  const points = [];
  const a = Math.atan2(y1 - y0, x1 - x0);
  const round = (cx, cy, from, to) => {
    const count = Math.ceil((Math.abs(to - from) * r) / 9);
    for (let i = 0; i <= count; i++) {
      const angle = from + ((to - from) * i) / count;
      points.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
    }
  };
  if (x0 === x1 && y0 === y1) round(x0, y0, 0, Math.PI * 2);
  else {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 9);
    const side = (sign, back) => {
      for (let i = 1; i < steps; i++) {
        const t = back ? 1 - i / steps : i / steps;
        const angle = a + (sign * Math.PI) / 2;
        points.push([
          x0 + (x1 - x0) * t + Math.cos(angle) * r,
          y0 + (y1 - y0) * t + Math.sin(angle) * r,
        ]);
      }
    };
    side(-1, false);
    round(x1, y1, a - Math.PI / 2, a + Math.PI / 2);
    side(1, true);
    round(x0, y0, a + Math.PI / 2, a + Math.PI * 1.5);
    points.push(points[0]);
  }
  return points;
};

export const outlinePath = shapes => {
  const path = new Path2D();
  shapes.forEach((shape, own) => {
    let open = false;
    for (const [x, y] of rim(shape)) {
      const covered = shapes.some((other, index) => index !== own && depth(other, x, y).room > 0.6);
      if (covered) open = false;
      else if (open) path.lineTo(x, y);
      else {
        path.moveTo(x, y);
        open = true;
      }
    }
  });
  return path;
};

const lengthOf = points =>
  points
    .slice(1)
    .reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0);

const toHeart = (() => {
  const far = Object.fromEntries(Object.keys(HOLES).map(name => [name, Infinity]));
  far.H = 0;
  for (let round = 0; round < LINES.length; round++)
    for (const { from, to, points } of LINES) {
      const long = lengthOf(points);
      far[from] = Math.min(far[from], far[to] + long);
      far[to] = Math.min(far[to], far[from] + long);
    }
  return far;
})();

export const wayFrom = (x, y) => {
  if (x < 60) return { left: toHeart.e + 250 - x, next: HOLES.e };
  let best = null;
  for (const { from, to, points } of LINES)
    points.forEach(([px, py], index) => {
      const away = Math.hypot(px - x, py - y);
      if (best && away >= best.away) return;
      const forward = toHeart[to] < toHeart[from];
      const rest = forward ? points.slice(index) : points.slice(0, index + 1).reverse();
      const next = rest[4] ?? rest.at(-1) ?? (forward ? HOLES[to] : HOLES[from]);
      const goal = forward ? to : from;
      best = { away, left: lengthOf(rest) + toHeart[goal], next, goal, rest: rest.length };
    });
  if (best.rest < 5 && best.goal !== 'H') {
    const lines = LINES.filter(({ from, to }) => from === best.goal || to === best.goal);
    const other = ({ from, to }) => (from === best.goal ? to : from);
    const line = lines.sort((a, b) => toHeart[other(a)] - toHeart[other(b)])[0];
    const points = line.from === best.goal ? line.points : [...line.points].reverse();
    best.next = points[5];
  }
  return best;
};

const POINTS = LINES.flatMap(({ points }) => points);

export const openingNear = (x, y, sx, sy) => {
  let best = null;
  for (const [px, py] of POINTS) {
    const dx = px - x;
    const dy = py - y;
    const away = Math.hypot(dx, dy);
    if (away < 12 || away > 135) continue;
    const along = (dx * sx + dy * sy) / away;
    if (along < 0.3) continue;
    const worth = along - away / 260;
    if (!best || worth > best.worth) best = { worth, dx: dx / away, dy: dy / away };
  }
  return best;
};
