import { BOARD_PAGE_Y, MAX_SCALE, PAGES, ROOM_BOARD } from './set-plan.js';

const DIVE_WIDTH = 150;
const DIVE_GROW = 1.3;

const PAN_IN = { x: 150, y: BOARD_PAGE_Y + 310, width: 490, height: 490 };

export const viewTweak = { panIn: false };

export const frameFor = (view, width, height) => {
  const page = PAGES[view.page];
  const focus = viewTweak.panIn && view.page === 'board' ? PAN_IN : view.focus;
  const fit = Math.min(width / focus.width, height / focus.height, MAX_SCALE);
  const scale = Math.max(fit, width / page.width, height / page.height);
  const frameWidth = width / scale;
  const frameHeight = height / scale;
  const left = focus.x + focus.width / 2 - frameWidth / 2;
  const top = focus.y + focus.height / 2 - frameHeight / 2;
  return {
    x: Math.min(Math.max(left, page.x), page.x + page.width - frameWidth),
    y: Math.min(Math.max(top, page.y), page.y + page.height - frameHeight),
    width: frameWidth,
    height: frameHeight,
  };
};

export const mixFrames = (from, to, t) => {
  const width = from.width * (to.width / from.width) ** t;
  const height = from.height * (to.height / from.height) ** t;
  const x = from.x + from.width / 2 + (to.x + to.width / 2 - from.x - from.width / 2) * t;
  const y = from.y + from.height / 2 + (to.y + to.height / 2 - from.y - from.height / 2) * t;
  return { x: x - width / 2, y: y - height / 2, width, height };
};

export const diveFrame = (frame, intoTable) => {
  const width = intoTable ? DIVE_WIDTH : frame.width * DIVE_GROW;
  const height = (width * frame.height) / frame.width;
  const x = intoTable ? ROOM_BOARD.x : frame.x + frame.width / 2;
  const y = intoTable ? ROOM_BOARD.y : frame.y + frame.height / 2;
  return { x: x - width / 2, y: y - height / 2, width, height };
};
