const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export function spreadProps({
  section,
  fore,
  walker,
  obstacles,
  anchors,
  maxScroll,
  home,
  calm,
  friends = [],
  views = [],
}) {
  const props = [...fore.children];
  const rate = calm ? 0 : 1.35;
  const view = section.clientWidth;
  const start = section.getBoundingClientRect().left;
  const layer = fore.getBoundingClientRect().left;
  const blocks = obstacles
    .filter(({ element }) => element)
    .map(({ element, room }) => ({ box: element.getBoundingClientRect(), room }))
    .filter(({ box }) => box.width)
    .flatMap(({ box, room }) => {
      const left = box.left - start;
      const right = box.right - start;
      const own = [left - room, right + room];
      return room ? [own] : [own, [view - right - 16, view - left + 16]];
    })
    .map(([left, right]) => [left - 16, right + 16]);
  const half = walker.getBoundingClientRect().width / 2 + 8;
  const reach = rate ? (rate * (anchors[1] - anchors[0])) / 2 : view / 2;
  const stops = anchors.map((anchor, index) => {
    const scroll = clamp(anchor, 0, maxScroll);
    const near = friends
      .filter(friend => friend.index === index)
      .map(({ span }) => [span[0] - scroll - 12, span[1] - scroll + 12]);
    return { slide: rate * scroll, guide: home + anchor - scroll, near };
  });
  for (const { scroll, at } of views)
    stops.push({ slide: rate * scroll, guide: home + at - scroll, near: [] });
  props.forEach(prop => {
    prop.style.removeProperty('--fx');
    prop.style.removeProperty('display');
  });
  const spots = props.map(prop => {
    const box = prop.getBoundingClientRect();
    return { base: box.left - layer, size: box.width };
  });
  const taken = [];
  props.forEach((prop, n) => {
    const { base, size } = spots[n];
    const free = x =>
      taken.every(([a, b]) => x + size + 24 < a || x > b + 24) &&
      stops.every(({ slide, guide, near }) => {
        const at = x - slide;
        if (at + size <= 0 || at >= view) return true;
        const clearBlocks = blocks.every(([left, right]) => at + size < left || at > right);
        const clearWalker = at + size < guide - half || at > guide + half;
        const clearFriends = near.every(([left, right]) => at + size < left || at > right);
        return clearBlocks && clearWalker && clearFriends;
      });
    for (let d = 0; d <= reach; d += 4) {
      const move = [d, -d].find(offset => free(base + offset));
      if (move === undefined) continue;
      prop.style.setProperty('--fx', `${move}px`);
      taken.push([base + move, base + move + size]);
      return;
    }
    prop.style.display = 'none';
  });
  fore.classList.add('placeret');
}
