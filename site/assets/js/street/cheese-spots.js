import { clash, obstacleBoxes } from './obstacles.js';

const HIGH = [1.18, 1.3, 1.42, 1.54];
const LOW = [0.5, 0.6, 0.7, 0.8];
const GATE = [1.12, 1.2, 1.3, 1.42];
const KNEE = 0.3;
const STEP = 5;
const SIZE = 0.46;
const REACH = 0.36;
const CASTLE_GAP = 2;

const sweep = (from, to, prefer) => {
  const spots = [];
  for (let x = Math.min(from, to); x <= Math.max(from, to); x += STEP) spots.push(x);
  return spots.sort((a, b) => Math.abs(a - prefer) - Math.abs(b - prefer));
};

const plan = (stops, gaps, calm) => {
  const slots = [];
  const park = stops.findIndex(stop => stop.classList.contains('park-ven'));
  for (let gap = 0; gap < gaps; gap++) {
    if (park >= 0 && gap === park) continue;
    const castle = stops[gap]?.closest('.borg') && stops[gap + 1]?.closest('.borg');
    if (castle && gap !== CASTLE_GAP) continue;
    const afterPark = park >= 0 && gap > park;
    const number = castle ? 1 : gap - (afterPark ? 1 : 0);
    slots.push({ key: `g${number}`, gap, high: !calm && number % 2 === 1 });
  }
  return slots;
};

const createWall = ({ section, layer, ground, walker }, unit) => {
  const home =
    (parseFloat(getComputedStyle(section).getPropertyValue('--gaa')) / 100 || 0.3) *
    layer.offsetWidth;
  const origin = layer.getBoundingClientRect().left + home;
  const floor = ground ? ground.getBoundingClientRect().top : walker.getBoundingClientRect().bottom;
  const size = unit * SIZE;
  const blocks = obstacleBoxes(section);
  const boxAt = (at, lift) => {
    const bottom = floor - lift * unit;
    const left = origin + at - size / 2;
    return { l: left, r: left + size, t: bottom - size, b: bottom };
  };
  const covered = (at, lift) => {
    const box = boxAt(at, lift);
    return blocks.reduce((sum, block) => {
      const wide = Math.min(box.r, block.r) - Math.max(box.l, block.l);
      const tall = Math.min(box.b, block.b) - Math.max(box.t, block.t);
      return sum + Math.max(0, wide) * Math.max(0, tall);
    }, 0);
  };
  return {
    find(positions, lifts) {
      for (const lift of lifts)
        for (const at of positions) if (!clash(boxAt(at, lift), blocks)) return { at, lift };
      return null;
    },
    leastCovered: (positions, lifts) =>
      lifts
        .flatMap(lift => positions.map(at => ({ at, lift, cover: covered(at, lift) })))
        .reduce((best, spot) => (spot.cover < best.cover ? spot : best)),
  };
};

const spotAtGate = (wall, door, unit, calm) => {
  const spot = calm
    ? wall.find(sweep(door + unit * 0.65, door + unit * 2, door + unit * 0.9), LOW)
    : wall.find(sweep(door - unit * 1.4, door - unit * 0.12, door - unit * 0.7), GATE);
  if (spot) return spot;
  return calm ? { at: door - unit * -0.9, lift: LOW[0] } : { at: door - unit * 0.7, lift: GATE[0] };
};

const spotInGap = (wall, high, [before, after], unit, calm) => {
  const from = before + unit * 0.3;
  const to = after - unit * 0.3;
  const middle = (from + to) / 2;
  const positions = sweep(from, to, middle);
  const [own, other] = high ? [HIGH, LOW] : [LOW, HIGH];
  const first = wall.find(positions, own);
  if (first) return { spot: first, high };
  const second = !calm && wall.find(positions, other);
  if (second) return { spot: second, high: !high };
  const wide = sweep(from - unit * 0.6, to + unit * 0.6, middle);
  const third = wall.find(wide, calm ? [...LOW, KNEE] : [...HIGH, ...LOW, KNEE]);
  if (third) return { spot: third, high: third.lift >= HIGH[0] };
  return { spot: wall.leastCovered(positions, own), high };
};

export const findSpots = (parts, stops, anchors, unit, calm) => {
  const slots = plan(stops, anchors.length - 1, calm);
  const wall = createWall(parts, unit);
  const [door] = anchors;
  const gate = spotAtGate(wall, door, unit, calm);
  return [
    {
      key: 'gate',
      high: !calm,
      spot: gate,
      reach: Math.max(0.6, Math.abs(gate.at - door) / unit + 0.25),
    },
    ...slots.map(({ key, gap, high }) => ({
      key,
      reach: REACH,
      ...spotInGap(wall, high, [anchors[gap], anchors[gap + 1]], unit, calm),
    })),
  ];
};
