import { BOARD_PAGE_Y, MAX_SCALE, PAGES, ROOM_BOARD, ZONES } from './set-plan.js';

const DIVE_WIDTH = 150;
const DIVE_GROW = 1.3;
const ZONE_ORDER = [
  'dial',
  'tray',
  'glass',
  'oven',
  'cloth',
  'pan',
  'board',
  'plate',
  'window',
  'table',
];

export const viewTweak = { panIn: false };
const PAN_IN = { x: 150, y: BOARD_PAGE_Y + 310, width: 490, height: 490 };

export const frameFor = (view, width, height) => {
  const page = PAGES[view.page],
    focus = viewTweak.panIn && view.page === 'board' ? PAN_IN : view.focus,
    fit = Math.min(width / focus.width, height / focus.height, MAX_SCALE),
    scale = Math.max(fit, width / page.width, height / page.height),
    frameWidth = width / scale,
    frameHeight = height / scale,
    left = focus.x + focus.width / 2 - frameWidth / 2,
    top = focus.y + focus.height / 2 - frameHeight / 2;
  return {
    x: Math.min(Math.max(left, page.x), page.x + page.width - frameWidth),
    y: Math.min(Math.max(top, page.y), page.y + page.height - frameHeight),
    width: frameWidth,
    height: frameHeight,
  };
};

export const mixFrames = (from, to, t) => {
  const width = from.width * (to.width / from.width) ** t,
    height = from.height * (to.height / from.height) ** t,
    x = from.x + from.width / 2 + (to.x + to.width / 2 - from.x - from.width / 2) * t,
    y = from.y + from.height / 2 + (to.y + to.height / 2 - from.y - from.height / 2) * t;
  return { x: x - width / 2, y: y - height / 2, width, height };
};

export const diveFrame = (frame, intoTable) => {
  const width = intoTable ? DIVE_WIDTH : frame.width * DIVE_GROW,
    height = (width * frame.height) / frame.width,
    x = intoTable ? ROOM_BOARD.x : frame.x + frame.width / 2,
    y = intoTable ? ROOM_BOARD.y : frame.y + frame.height / 2;
  return { x: x - width / 2, y: y - height / 2, width, height };
};

export const zoneOrder = page => {
  const low = PAGES[page].y,
    high = low + PAGES[page].height;
  return ZONE_ORDER.filter(name => ZONES[name].y >= low && ZONES[name].y < high);
};
