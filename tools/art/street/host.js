export const pieces = [];
let pieceHost = null;

export const piece = (name, content, frame = null) => {
  if (!pieceHost) return content;
  pieces.push({ host: pieceHost, name, content, box: frame });
  return '';
};

export const OPEN = new Set([
  'park',
  'h-borg',
  'h-kiosk',
  'hus-horoskop',
  'skygge',
  'h-skyggeborg',
]);

export const symbol = (id, w, h, content) =>
  `<symbol id="${id}"${OPEN.has(id) ? ' overflow="visible"' : ''} viewBox="0 0 ${w} ${h}">${content}</symbol>`;

export const drawHost = (id, w, h, draw, open = false) => {
  if (open) OPEN.add(`hus-${id}`);
  pieceHost = { id, w, h, open };
  const content = draw();
  pieceHost = null;
  return content;
};
