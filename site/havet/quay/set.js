export const GROUND = 724;
export const WATERLINE = 774;
export const HORIZON = 534;

export const BOUNDS = { camera: -520, exit: -600, sign: -210, walkTo: 1540 };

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

const inSky = (id, [x, high, width, height], extra) => ({
  ...item('himmel', 'gade', id, [x, 0, width, height], extra),
  high,
});

const onPlanks = (layer, id, [x, width, height], extra) =>
  kaj(layer, id, [x, GROUND - height, width, height], extra);

/** A little wider than its place, so no water shows between two pieces. */
const planks = x => kaj('kaj', 'dok', [x - 1.5, GROUND, 1483, 380.8]);

const lamp = x => kaj('bag', 'lygter-1', [x, 458, 90, 266], { when: 'lygter', glows: true });

export const SET = [
  inSky('sol', [1725, 0.1, 150, 150], { when: 'day', glows: true, sky: true }),
  inSky('maane', [1732, 0.1, 136, 136], { when: 'night', glows: true, sky: true }),
  inSky('sky-2', [-1500, 0.14, 225, 102]),
  inSky('sky-1', [-980, 0.34, 300, 135]),
  inSky('sky-2', [-560, 0.09, 225, 102]),
  inSky('sky-1', [-160, 0.27, 300, 135]),
  inSky('sky-2', [330, 0.09, 225, 102]),
  inSky('sky-1', [690, 0.37, 300, 135]),
  inSky('sky-1', [1060, 0.08, 300, 135]),
  inSky('sky-2', [1470, 0.34, 225, 102]),
  inSky('sky-1', [2060, 0.2, 300, 135]),
  inSky('sky-2', [2520, 0.06, 225, 102]),
  inSky('sky-1', [2860, 0.32, 300, 135]),
  inSky('sky-2', [3500, 0.14, 225, 102]),
  kaj('fjern', 'fjernt', [-1615, 302, 2080, 234]),
  kaj('fjern', 'fjernt', [465, 302, 2080, 234]),
  kaj('fjern', 'fjernt', [2545, 302, 2080, 234]),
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
  planks(-3000),
  planks(-1520),
  planks(-40),
  kaj('kaj', 'dok-ende', [1440, GROUND - 60, 140, 440]),
  kaj('kaj', 'dok-ende', [1868, GROUND - 60, 140, 440], { flip: true }),
  planks(2005),
  planks(3485),
];

export const CAPTAIN = item('kaj', 'folk', 'kaptajn', [1440, GROUND - 156, 120, 160]);

export const STRIPS = [
  { id: 'boelge-2', y: 752, layer: 'skib' },
  { id: 'boelge-1', y: 884, layer: 'foran' },
  { id: 'boelge-1', y: 1030, layer: 'foran' },
];

export const SKY = { x: 1717, high: 0.1, width: 166, height: 166, sky: true };

/** Where the name on the boathouse ends, and there is room for what the captain calls. */
export const NAME_ENDS = 1388;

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
