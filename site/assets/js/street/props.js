import { clamp } from '../core/numbers.js';

const FRONT = 1.35;
const STEP = 4;

const widened = ([left, right], by) => [left - by, right + by];
const apart = (at, size, [left, right]) => at + size < left || at > right;

const blockedBands = (obstacles, start, view) =>
  obstacles
    .map(({ element, room }) => ({ box: element.getBoundingClientRect(), room }))
    .filter(({ box }) => box.width)
    .flatMap(({ box, room }) => {
      const band = [box.left - start, box.right - start];
      const mirrored = [view - band[1], view - band[0]];
      return room ? [widened(band, room)] : [band, widened(mirrored, 16)];
    })
    .map(band => widened(band, 16));

const viewsFrom = (way, shift, rate) => {
  const maxScroll = way.maxScroll - shift;
  const stops = way.anchors.map((anchor, index) => {
    const at = anchor - shift;
    const scroll = clamp(at, 0, maxScroll);
    const near = way.guests
      .filter(guest => guest.index === index)
      .map(({ span }) => [span[0] - shift - scroll - 12, span[1] - shift - scroll + 12]);
    return { slide: rate * scroll, guide: way.home + at - scroll, near };
  });
  const at = way.floor - shift;
  const scroll = Math.max(0, Math.round(way.scrollAt(way.floor))) - shift;
  stops.push({ slide: rate * scroll, guide: way.home + at - scroll, near: [] });
  return stops;
};

export function placeProps({ section, front, walker, capsule, motto, prev, next }, way, calm) {
  const props = [...front.children];
  const rate = calm ? 0 : FRONT;
  const shift = calm ? 0 : way.added;
  const view = section.clientWidth;
  const start = section.getBoundingClientRect().left;
  const layer = front.getBoundingClientRect().left;
  const obstacles = [
    { element: capsule, room: 96 },
    { element: motto, room: 96 },
    { element: prev, room: 0 },
    { element: next, room: 0 },
  ];
  const blocks = blockedBands(obstacles, start, view);
  const half = walker.getBoundingClientRect().width / 2 + 8;
  const [first, second] = way.anchors;
  const reach = rate ? (rate * (second - first)) / 2 : view / 2;
  const views = viewsFrom(way, shift, rate).map(({ slide, guide, near }) => ({
    slide,
    bands: [...blocks, [guide - half, guide + half], ...near],
  }));
  for (const prop of props) {
    prop.style.removeProperty('--fx');
    prop.style.removeProperty('display');
  }
  const spots = props.map(prop => {
    const box = prop.getBoundingClientRect();
    return { base: box.left - layer, size: box.width };
  });
  const taken = [];
  const free = (x, size) =>
    taken.every(([left, right]) => x + size + 24 < left || x > right + 24) &&
    views.every(({ slide, bands }) => {
      const at = x - slide;
      return at + size <= 0 || at >= view || bands.every(band => apart(at, size, band));
    });
  const roomFor = ({ base, size }) => {
    for (let distance = 0; distance <= reach; distance += STEP) {
      const move = [distance, -distance].find(offset => free(base + offset, size));
      if (move !== undefined) return move;
    }
    return null;
  };
  props.forEach((prop, n) => {
    const { base, size } = spots[n];
    const move = roomFor(spots[n]);
    if (move === null) {
      prop.style.display = 'none';
      return;
    }
    prop.style.setProperty('--fx', `${move}px`);
    taken.push([base + move, base + move + size]);
  });
  const visible = props.some(prop => prop.style.display !== 'none' && !prop.matches('.pullert'));
  front.classList.toggle('placeret', visible);
}
