// The quay's own measure: along from the middle of the gate, up from the ground, then the size.
// It is the quay of Bollehavet, in the order it has there.

export const SHEETS = {
  quay: '/havet/art/kaj.svg',
  arrival: '/assets/ankomst.svg',
};

/** Where the harbour ends and the town's own paving begins. */
export const EDGE = -972;

export const AFLOAT = [
  ['quay', 'skib', [-2050, -66, 640, 384], 'velk-skib'],
  ['arrival', 'kapsel', [-3090, -40, 620, 300], 'velk-kapsel'],
];

export const ON_THE_PLANKS = [
  ['quay', 'baadhus', [-2480, 0, 440, 474]],
  ['quay', 'baadhus-moerk', [-2480, 0, 440, 474]],
  ['quay', 'kasser', [-1640, 0, 256, 155]],
  ['quay', 'garn', [-1330, 0, 260, 181], 'velk-garn'],
  ['arrival', 'pullert-kaj', [-1730, 0, 62, 62]],
];

export const PLANKS = ['quay', 'dok', [0, -380, 1483, 380.8]];

export const WALL = ['arrival', 'kajkant', [EDGE - 38, -1000, 110, 1000]];

export const BEHIND_HIM = [
  ['arrival', 'byport', [-364.5, 0, 729, 802], 'velk-mur'],
  ['arrival', 'port-stolpe', [-216, 0, 231, 143.5]],
  ['arrival', 'port-stolpe', [158, 0, 231, 143.5]],
  ['arrival', 'port-bom', [-216, 0, 231, 143.5], 'velk-bom'],
  ['arrival', 'port-bom', [158, 0, 231, 143.5], 'velk-bom modsat'],
];

export const IN_FRONT_OF_HIM = [['arrival', 'byport-for', [-364.5, 0, 729, 802], 'velk-mur']];

export const SIGN = ['arrival', 'port-skilt', [-364.5, 0, 729, 802], 'velk-skilt'];

export const MOSAIC = ['arrival', 'mosaik', [-230, -250, 460, 156]];

export const COUNTER = [214, -14, 146, 194.7];

// They move faster than the quay, and have left the picture before its edge is reached.
export const NEAREST = [
  ['arrival', 'paele', [-2050, -330, 166, 420]],
  ['arrival', 'maage-sid', [-2010, 69, 84, 112]],
];

export const GULL = ['maage-flyv-1', 'maage-flyv-2'];

/** How far down the rows of waves lie, the first of them behind the planks. */
export const WAVES = [28, 160, 306, 470, 650];
export const DEEP = 266;
