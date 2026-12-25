export const HATS = {
  soejle: [0.04, 0.06],
  gaardport: [0.17, 0.04],
  kurv: [0.06, 0.045],
  pumpe: [0.09, 0.04],
  trae: [0.02, 0.075],
  postkasse: [0.045, 0.05],
};
const SIGNS = '.uk b, .doerblad, a.sal, a.kortknap, .borg-banner, .stemsk';

const lampsOf = (section, shift, top) =>
  [...section.querySelectorAll('.gade-pynt .lygte')]
    .map(lamp => lamp.getBoundingClientRect())
    .filter(rect => rect.width > 0)
    .map(rect => ({
      x: rect.left - shift + rect.width / 2,
      top: rect.top - top + rect.height * 0.05,
    }))
    .sort((a, b) => a.x - b.x);

const furnitureOf = (section, shift, top) =>
  [...section.querySelectorAll('.gade-pynt .pynt, .gade-mellem .ting')]
    .filter(item => !item.classList.contains('lygte'))
    .map(item => ({
      rect: item.getBoundingClientRect(),
      kind: [...item.classList].find(name => name in HATS),
    }))
    .filter(({ rect }) => rect.width > 0)
    .map(({ rect, kind }) => ({
      x: rect.left - shift + rect.width / 2,
      y: rect.top - top,
      h: rect.height,
      kind,
    }));

const doorsOf = (list, shift) =>
  [...list.querySelectorAll('.doerblad, a.sal, a.kortknap')]
    .map(door => door.getBoundingClientRect())
    .map(rect => [rect.left - shift - 4, rect.right - shift + 4]);

const liftOf = item =>
  parseFloat(getComputedStyle(item.closest('.hus') || item).translate.split(' ')[1]) || 0;

const signsOf = (section, shift, top) =>
  [...section.querySelectorAll(SIGNS)]
    .map(item => {
      const lift = liftOf(item);
      return { rect: item.getBoundingClientRect(), lift };
    })
    .filter(({ rect }) => rect.width > 0)
    .map(({ rect, lift }) => ({
      left: rect.left - shift - 4,
      right: rect.right - shift + 4,
      top: rect.top - top - lift - 6,
      bottom: rect.bottom - top - lift + 2,
    }));

const bubblesOf = (section, shift, top) =>
  [...section.querySelectorAll('.taeller-boble')]
    .map(bubble => {
      bubble.style.display = 'block';
      const rect = bubble.getBoundingClientRect();
      bubble.style.removeProperty('display');
      return rect;
    })
    .filter(rect => rect.width > 0)
    .map(rect => ({
      left: rect.left - shift - 6,
      right: rect.right - shift + 6,
      top: rect.top - top - 5,
      bottom: rect.bottom - top + 10,
    }));

export const measureStreet = (section, strip, list) => {
  const { left, top } = strip.getBoundingClientRect();
  const shift = left - strip.scrollLeft;
  const houses = [...list.children].map(house => house.getBoundingClientRect());
  const [castle] = houses;
  const lamps = lampsOf(section, shift, top);
  const gaps = houses
    .slice(0, -1)
    .map((house, i) => (house.right + houses[i + 1].left) / 2 - shift);
  const furniture = furnitureOf(section, shift, top);
  const doors = doorsOf(list, shift);
  const signs = signsOf(section, shift, top);
  const bubbles = bubblesOf(section, shift, top);
  const ground = strip.clientHeight - section.querySelector('.gade-jord').offsetHeight;
  return {
    house: (houses[1] || castle).width,
    lamps,
    gaps,
    furniture,
    doors,
    signs,
    bubbles,
    blocks: [...signs, ...bubbles],
    ground,
    castle: { x: castle.left - shift, wide: castle.width },
    pavement: strip.clientHeight - ground,
  };
};

export const meets = (blocks, left, top, right, bottom) =>
  blocks.some(
    block => left < block.right && right > block.left && top < block.bottom && bottom > block.top,
  );

export const crosses = (blocks, points) =>
  points.some(([x, y]) => meets(blocks, x - 1, y - 1, x + 1, y + 1));

export const clearOfDoors = (measures, x, half) =>
  measures.doors.every(([left, right]) => x + half < left || x - half > right);
