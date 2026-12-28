import { makeSymbol } from '../../assets/js/core/elements.js';
import { loadImage, svgAddress } from '../../assets/js/core/pictures.js';

const sheets = new Map();
const SVG = 'http://www.w3.org/2000/svg';

const SHEETS = {
  gade: '/assets/gade.svg?v=13',
  kvarter: '/assets/kvarter.svg?v=3',
  kaj: '/havet/art/kaj.svg',
  folk: '/havet/art/folk.svg',
  hatte: '/havet/art/hatte.svg',
  ting: '/havet/art/ting.svg',
};

const fetchSheet = address =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const fail = () => reject(new Error(`sheet ${address}`));
    request.open('GET', address);
    request.responseType = 'document';
    request.overrideMimeType('image/svg+xml');
    request.onload = () =>
      request.status === 200 && request.responseXML ? resolve(request.responseXML) : fail();
    request.onerror = fail;
    request.send();
  });

const loadSheet = name => {
  if (!sheets.has(name)) {
    const loading = fetchSheet(SHEETS[name] ?? name);
    sheets.set(name, loading);
    loading.catch(() => sheets.delete(name));
  }
  return sheets.get(name);
};

const boxOf = node => (node.getAttribute('viewBox') || '0 0 100 100').split(/[\s,]+/).map(Number);

/** Fills in the colours a stylesheet would give a drawing; without one it keeps its own. */
const painted = (drawing, paints) =>
  drawing.replace(/var\((--[a-z-]+)[^)]*\)/g, (own, name) => paints.get(name) || own);

export const drawingImage = async (parts, [x, y, width, height], scale = 2, paints = null) => {
  const inside = await Promise.all(
    parts.map(async ({ sheet, id, at, hide = [] }) => {
      const symbol = (await loadSheet(sheet)).getElementById(id);
      if (!symbol) throw new Error(`symbol ${sheet}#${id}`);
      const copy = symbol.cloneNode(true);
      for (const query of hide) copy.querySelectorAll(query).forEach(node => node.remove());
      const [bx, by, bw, bh] = boxOf(symbol);
      const [px, py, pw, ph] = at ?? [bx, by, bw, bh];
      const drawing = paints ? painted(copy.innerHTML, paints) : copy.innerHTML;
      return `<svg x="${px}" y="${py}" width="${pw}" height="${ph}" viewBox="${bx} ${by} ${bw} ${bh}" overflow="visible">${drawing}</svg>`;
    }),
  );
  return loadImage(
    svgAddress(
      `<svg xmlns="${SVG}" width="${Math.ceil(width * scale)}" height="${Math.ceil(height * scale)}" viewBox="${x} ${y} ${width} ${height}">${inside.join('')}</svg>`,
    ),
  );
};

export const symbolImage = async (sheet, id, scale = 2, paints = null) => {
  const symbol = (await loadSheet(sheet)).getElementById(id);
  if (!symbol) throw new Error(`symbol ${sheet}#${id}`);
  return drawingImage([{ sheet, id }], boxOf(symbol), scale, paints);
};

export const symbolUse = (sheet, id, className) => {
  const symbol = makeSymbol(`${SHEETS[sheet] ?? sheet}#${id}`, { 'aria-hidden': 'true' });
  if (className) symbol.setAttribute('class', className);
  return symbol;
};
