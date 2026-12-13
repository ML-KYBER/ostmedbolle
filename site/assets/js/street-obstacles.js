const SELECTORS = [
  '.univers-kort .uk b',
  '.univers-kort .uk span',
  '.univers-kort .uk .doerblad',
  '.univers-kort .borg-banner',
  '.univers-kort .port-lys',
  '.gade-pynt .lygte',
  '.gade-pynt .gadeskilt',
  '.by-figurer > *',
];

export const obstacleBoxes = section => {
  const boxes = [];
  for (const selector of SELECTORS)
    for (const el of section.querySelectorAll(selector)) {
      const box = el.getBoundingClientRect();
      if (box.width > 1 && box.height > 1)
        boxes.push({ l: box.left, r: box.right, t: box.top, b: box.bottom });
    }
  const castle = section.querySelector('.borg svg.facade');
  if (castle) {
    const box = castle.getBoundingClientRect();
    boxes.push({
      l: box.left + box.width * 0.2,
      r: box.left + box.width * 0.42,
      t: box.top + box.height * 0.4,
      b: box.top + box.height * 0.6,
    });
  }
  return boxes;
};

export const clash = (box, boxes, margin = 4) =>
  boxes.some(
    other =>
      box.l < other.r + margin &&
      box.r > other.l - margin &&
      box.t < other.b + margin &&
      box.b > other.t - margin,
  );
