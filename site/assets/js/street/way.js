import { clamp } from '../core/numbers.js';

const HOUSE_DOOR = 0.8125;
const PARK_BENCH = 1.52;
const MOUTH = 0.912;
const WALK = 2.4;
const LEAD = 0.3;

const doorShare = stop => {
  if (stop.classList.contains('hus')) return HOUSE_DOOR;
  return stop.classList.contains('park-ven') ? PARK_BENCH : 0.5;
};

const middleOf = numbers => numbers.sort((a, b) => a - b)[numbers.length >> 1];

export const createWay = (parts, calm) => {
  const { section, strip, links, walker, barrier, abyss, sign } = parts;
  const last = links.length - 1;
  const way = {
    last,
    anchors: [],
    guests: [],
    home: 0,
    added: 0,
    rest: 0,
    speed: 600,
    maxScroll: 0,
    fullScroll: 0,
    floor: 0,
    sign: 0,
    mouth: 0,
    lead: 0,
    duskFrom: 0,
    duskTo: 0,
  };

  const measureStops = () => {
    const stripLeft = strip.getBoundingClientRect().left;
    const style = getComputedStyle(section);
    const share = parseFloat(style.getPropertyValue('--gaa')) / 100 || 0.3;
    way.home = section.clientWidth * share;
    way.added = parseFloat(style.getPropertyValue('--mere')) || 0;
    way.anchors = links.map(stop =>
      Math.round(
        stop.getBoundingClientRect().left -
          stripLeft +
          strip.scrollLeft +
          stop.offsetWidth * doorShare(stop) -
          way.home,
      ),
    );
    const gaps = way.anchors.slice(1).map((anchor, i) => anchor - way.anchors[i]);
    way.speed = (middleOf(gaps) || 250) * WALK;
    way.rest = Math.max(0, way.home - section.clientWidth / 2);
  };

  const measureEnds = () => {
    const stripLeft = strip.getBoundingClientRect().left;
    const end = barrier.getBoundingClientRect().right - stripLeft + strip.scrollLeft;
    way.floor = Math.min(way.anchors[0], Math.round(end + walker.offsetWidth * 0.62 - way.home));
    way.fullScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
    const box = abyss.getBoundingClientRect();
    const castle = abyss.previousElementSibling.getBoundingClientRect();
    const post = sign.getBoundingClientRect();
    const shift = strip.scrollLeft - stripLeft - way.home;
    way.maxScroll = Math.max(0, Math.round(way.fullScroll - (box.right - castle.right)));
    way.sign = Math.round(post.left + post.width / 2 + shift);
    way.mouth = Math.round(box.left + box.width * MOUTH + shift);
    way.lead = section.clientWidth * LEAD - way.home;
  };

  const measureGuests = () => {
    const { shadowland, friend, people } = parts;
    const shift = strip.scrollLeft - strip.getBoundingClientRect().left;
    const spanOf = element => {
      const box = element.getBoundingClientRect();
      return [box.left + shift, box.right + shift];
    };
    way.duskFrom = shadowland.getBoundingClientRect().left + shift - way.home;
    way.duskTo = Math.max(way.duskFrom + 1, way.anchors[last]);
    way.guests = [
      { index: links.indexOf(friend), span: spanOf(friend) },
      ...people
        .map(person => ({
          index: links.indexOf(person.parentElement.querySelector('.uk')),
          span: spanOf(person),
        }))
        .filter(({ index }) => index >= 0),
    ];
  };

  const within = (spot, end = way.mouth) => clamp(spot, way.floor, end);
  const atBarrier = spot => spot <= way.floor + 2;

  const lean = spot => {
    const [start] = way.anchors;
    if (spot >= start) return Math.max(spot, start + way.rest);
    if (way.floor + way.rest <= 0) return spot + way.rest;
    return ((spot - way.floor) * (start + way.rest)) / (start - way.floor);
  };

  const scrollAt = spot => {
    const gate = way.anchors[last];
    if (spot <= gate) return clamp(lean(spot), 0, way.maxScroll);
    const base = clamp(gate, 0, way.maxScroll);
    const offset = gate - base;
    const t = calm ? 0 : clamp((spot - gate) / section.clientWidth, 0, 1);
    const drift = (Math.min(offset, way.lead) - offset) * t * t * (3 - 2 * t);
    return clamp(spot - offset - drift, base, way.fullScroll);
  };

  const nearest = spot =>
    way.anchors.reduce(
      (best, anchor, i) =>
        Math.abs(anchor - spot) < Math.abs(way.anchors[best] - spot) ? i : best,
      0,
    );

  const nextStop = (from, direction) =>
    way.anchors.reduce((best, anchor, i) => {
      if ((anchor - from) * direction <= 2) return best;
      return best < 0 || (anchor - way.anchors[best]) * direction < 0 ? i : best;
    }, -1);

  return Object.assign(way, {
    measureStops,
    measureEnds,
    measureGuests,
    within,
    atBarrier,
    scrollAt,
    nearest,
    nextStop,
  });
};
