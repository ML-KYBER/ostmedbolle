export const GROUND = 724;
export const WATERLINE = 774;
export const HORIZON = 534;

export const FRAME = {
  wide: { x: 1400, middle: 450, height: 900 },
  tall: { x: 1675, middle: 484, height: 1060 },
};

export const BOUNDS = { camera: -480, exit: -560, sign: -210, walkTo: 1540 };

const item = (layer, sheet, id, [x, y, width, height], extra = {}) => ({
  id,
  sheet,
  x,
  y,
  width,
  height,
  layer,
  ...extra,
});

const kaj = (layer, id, box, extra) => item(layer, 'kaj', id, box, extra);
const gade = (layer, id, box, extra) => item(layer, 'gade', id, box, extra);

const onPlanks = (layer, id, [x, width, height], extra) =>
  kaj(layer, id, [x, GROUND - height, width, height], extra);

const lamp = x => kaj('bag', 'lygter-1', [x, 458, 90, 266], { when: 'lygter', glows: true });

export const SET = [
  gade('himmel', 'sol', [1745, 74, 110, 110], { when: 'day', glows: true, sky: true }),
  gade('himmel', 'maane', [1750, 79, 100, 100], { when: 'night', glows: true, sky: true }),
  gade('himmel', 'sky-1', [-380, 110, 190, 86]),
  gade('himmel', 'sky-2', [190, 190, 150, 68]),
  gade('himmel', 'sky-1', [700, 100, 200, 90]),
  gade('himmel', 'sky-2', [1105, 140, 150, 68]),
  gade('himmel', 'sky-1', [1490, 176, 160, 72]),
  gade('himmel', 'sky-2', [2150, 90, 170, 76]),
  kaj('fjern', 'fjernt', [-940, 356, 1600, 180]),
  kaj('fjern', 'fjernt', [660, 356, 1600, 180]),
  kaj('fjern', 'fjernt', [2260, 356, 1600, 180]),
  kaj('skib', 'skib', [80, 406, 640, 384]),
  onPlanks('bag', 'garn', [-275, 260, 181]),
  lamp(-110),
  lamp(440),
  lamp(1012),
  onPlanks('bag', 'ostebod', [0, 244, 228], { when: 'ostebod' }),
  kaj('bag', 'flag', [420, GROUND - 221, 420, 221], { when: 'flag' }),
  onPlanks('bag', 'kasser', [250, 256, 155]),
  onPlanks('bag', 'statue', [516, 124, 234], { when: 'statue' }),
  onPlanks('bag', 'tavle', [828, 224, 240]),
  kaj('bag', 'baadhus', [1050, 250, 440, 474]),
  kaj('bag', 'baadhus-moerk', [1050, 250, 440, 474], { when: 'shut' }),
  onPlanks('bag', 'baenk-hav', [650, 174, 97], { when: 'baenk' }),
  item('bag', 'folk', 'skorpe', [285, GROUND - 156, 120, 160], { when: 'bagt' }),
  onPlanks('bag', 'kran', [2010, 406, 416]),
  kaj('kaj', 'dok', [-1520, GROUND, 1480, 380]),
  kaj('kaj', 'dok', [-40, GROUND, 1480, 380]),
  kaj('kaj', 'dok-ende', [1440, GROUND - 60, 140, 440]),
  kaj('kaj', 'dok-ende', [1868, GROUND - 60, 140, 440], { flip: true }),
  kaj('kaj', 'dok', [2005, GROUND, 1480, 380]),
];

export const CAPTAIN = item('kaj', 'folk', 'kaptajn', [1440, GROUND - 156, 120, 160]);

export const STRIPS = [
  { id: 'boelge-2', y: 752, layer: 'skib' },
  { id: 'boelge-1', y: 884, layer: 'foran' },
];

export const SKY = { x: 1733, y: 62, width: 134, height: 134, sky: true };

export const SPLASH = { x: 1532, y: 774, width: 336, height: 48 };

const PAPERS = [
  { x: 856, y: 540, width: 46, height: 58, turn: -4, fill: '#fff9ee' },
  { x: 914, y: 534, width: 50, height: 48, turn: 3, fill: '#ffe27f' },
  { x: 978, y: 542, width: 44, height: 60, turn: 5, fill: '#fff9ee' },
  { x: 864, y: 612, width: 48, height: 40, turn: 2, fill: '#cfeafa' },
  { x: 924, y: 596, width: 56, height: 56, turn: -3, fill: '#ffffff', when: 'foto' },
];

export const SIGN = { x: -450, y: GROUND - 176, width: 190, height: 176 };

export const setFor = flags =>
  [...SET, CAPTAIN].filter(entry => !entry.when || flags.has(entry.when));

export const papersFor = flags => PAPERS.filter(entry => !entry.when || flags.has(entry.when));

export const flagsFor = ({ night = false, built = new Set(), done = {} }) =>
  new Set([
    night ? 'night' : 'day',
    ...built,
    ...(done.fyr ? [] : ['shut']),
    ...(done.ost ? ['roeg'] : []),
    ...(done.hvede ? ['bagt'] : []),
    ...(done.sael ? ['foto'] : []),
  ]);
