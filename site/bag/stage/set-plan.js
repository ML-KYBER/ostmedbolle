export const UNIT = 100;
export const LINE = 3.2;
export const MAX_SCALE = 2.3;
export const BOARD_PAGE_Y = 2000;

export const PAGES = {
  room: { x: -520, y: -80, width: 1740, height: 1090 },
  board: { x: -520, y: BOARD_PAGE_Y - 80, width: 1740, height: 1090 },
};

export const SPOTS = {
  table: { x: 385, y: 676, pitch: 26 },
  tray: { x: 576, y: 496, pitch: 10 },
  plate: { x: -270, y: 680, pitch: 26 },
  board: { x: 306, y: BOARD_PAGE_Y + 456, pitch: 58 },
  pan: { x: 500, y: BOARD_PAGE_Y + 650, pitch: 58 },
};

export const ZONES = {
  dial: { x: 630, y: 298, width: 48, height: 48 },
  glass: { x: 490, y: 376, width: 172, height: 132 },
  oven: { x: 470, y: 358, width: 212, height: 168 },
  pan: { x: 414, y: BOARD_PAGE_Y + 564, width: 172, height: 172 },
};

export const VIEWS = {
  table: { page: 'room', home: 'table', focus: { x: 20, y: 84, width: 700, height: 700 } },
  dough: { page: 'room', home: 'table', focus: { x: 225, y: 436, width: 330, height: 330 } },
  oven: { page: 'room', home: 'tray', focus: { x: 411, y: 286, width: 330, height: 330 } },
  board: {
    page: 'board',
    home: 'board',
    focus: { x: 150, y: BOARD_PAGE_Y + 268, width: 350, height: 350 },
  },
  plate: { page: 'room', home: 'plate', focus: { x: -468, y: 440, width: 330, height: 330 } },
};

export const PICTURE = {
  width: 1080,
  height: 1350,
  frame: { x: -512, y: 330, width: 424, height: 530 },
};

export const PEOPLE = {
  baker: { x: 150, y: 604, scale: 1.18 },
  apprentice: { x: 512, y: 712, scale: 0.66 },
  apprenticeHold: { x: -408, y: 712, scale: 0.66 },
};

export const CLOCK = { x: 96, y: 318 };
export const DIAL = { x: 654, y: 322 };
export const ROOM_BOARD = { x: 632, y: 668 };
