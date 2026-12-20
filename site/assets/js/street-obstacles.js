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
const CASTLE = [
  [0.2, 0.42, 0.4, 0.6],
  [0.52, 0.7, 0.36, 0.7],
  [0.75, 0.79, 0.752, 0.8],
  [0.906, 0.946, 0.752, 0.8],
];
const KIOSK = [
  [0.1, 0.625, 0.49, 0.834],
  [0.625, 0.992, 0.486, 0.753],
];
const DRAWN = { '.borg': CASTLE, '.kiosk': KIOSK };

export const obstacleBoxes = section => {
  const boxes = [];
  for (const selector of SELECTORS)
    for (const el of section.querySelectorAll(selector)) {
      const box = el.getBoundingClientRect();
      if (box.width > 1 && box.height > 1)
        boxes.push({ l: box.left, r: box.right, t: box.top, b: box.bottom });
    }
  for (const [name, parts] of Object.entries(DRAWN)) {
    const box = section.querySelector(`.univers-kort ${name} svg.facade`)?.getBoundingClientRect();
    if (!box) continue;
    for (const [l, r, t, b] of parts)
      boxes.push({
        l: box.left + box.width * l,
        r: box.left + box.width * r,
        t: box.top + box.height * t,
        b: box.top + box.height * b,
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
