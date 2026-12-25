const linear = channel => {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
};

export const linearOf = hex => [1, 3, 5].map(at => linear(parseInt(hex.slice(at, at + 2), 16)));
export const linearOfBytes = rgb => rgb.map(linear);

const tone = (day, night = day) => ({ day: linearOf(day), night: linearOf(night) });

export const INK = '#2b1d14';
export const CREAM = '#fff9ee';
export const PAPER = '#f9f3e8';
export const CHEESE = '#ffb43f';
export const ORANGE = '#ff632c';

export const TONES = {
  ink: tone(INK, '#1b1426'),
  core: tone(CREAM, '#5b4b8a'),
  dado: tone('#ffe0a6', '#4a3d60'),
  dadoLine: tone('#e0aa72', '#382e4b'),
  dadoStripe: tone('#7fbb8a', '#4a3d60'),
  brickCore: tone('#c2ab8b', '#5b4b8a'),
  brickWall: tone('#cdb48c', '#4a3f6b'),
  paintLine: tone('#8a5a3a', '#5b4b8a'),
  flags: [ORANGE, '#7fbb8a', CHEESE, '#ff8fa3', '#7cc8f2'].map(hex => tone(hex, '#5b4b8a')),
  leaf: tone('#7fbb8a'),
  leafDark: tone('#4e9a63'),
  pennant: tone(ORANGE, '#c94f2a'),
  wall: tone('#fff3d6', '#4a3f6b'),
  ceiling: tone('#f3e2c6', '#4a3d60'),
  reveal: tone('#f3e6cf', '#5a4b73'),
  floor: tone('#e0aa72', '#5a4a6e'),
  floorLight: tone('#f0c88e', '#7d76a6'),
  joint: tone('#c99a6a', '#4a3d5c'),
  slabEdge: tone('#b47a3e', '#382e4b'),
  stone: tone('#f3e2c6', '#6a6191'),
  section: tone('#d2693f', '#3a2f55'),
  sectionMark: tone('#8f5426', '#2b2340'),
  pavement: tone('#ece2d1', '#2f3550'),
  kerb: tone('#d9cbb4', '#434a6a'),
  nicheBack: tone('#ddeff8', '#ffd98a'),
  nicheShade: tone('#b9c8d6', '#f0ae55'),
  ledge: tone(CREAM, '#ecd9b4'),
  wallShade: tone('#e6cd96', '#382e4b'),
  brass: tone('#e8a93a', '#e8a93a'),
  inlay: tone('#c97a12', '#ffb43f'),
  lamp: tone('#fff3d6', '#fffdf7'),
  wood: tone('#8a5a3a', '#4a3324'),
  woodLight: tone('#b47a3e', '#5a4a42'),
  glow: tone('#ffd84a'),
  glowFaint: tone('#ff8a3d'),
  cutOut: tone(CREAM, CREAM),
  shadow: tone('#b47a3e', '#382e4b'),
};

export const SKY = {
  day: ['#b9dff8', '#dbeefa', '#e3f1fb', '#e6f1f7', '#eef0ec', '#fbefd9'],
  night: ['#0b1230', '#152043', '#172247', '#182449', '#1f2c54', '#2a3a66'],
  stops: [0, 0.45, 0.55, 0.6, 0.75, 1],
};
