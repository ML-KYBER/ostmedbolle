import { steder } from '../../../assets/js/places/place-data.js';
import { clearPadding, fitPadding, map } from '../map/map.js';
import { sheet, sheetContent } from '../core/panel.js';
import { boundsOf } from '../places/places.js';
import { state } from '../core/state.js';
import { placePoints } from '../map/points.js';
import { narrowScreen, query, reducedMotion } from '../core/page.js';

let savedPins = null;
let leaveWatcher = null;

const pinSource = () => map.getSource('steder');

export const restorePins = () => {
  leaveWatcher?.disconnect();
  leaveWatcher = null;
  if (!savedPins) return;
  pinSource()?.setData(savedPins);
  savedPins = null;
};

const watchLeaving = () => {
  if (leaveWatcher) return;
  leaveWatcher = new MutationObserver(() => {
    if (state.view !== 'spoerg') restorePins();
  });
  leaveWatcher.observe(sheetContent, { childList: true });
  leaveWatcher.observe(sheet, { attributes: true });
};

export const showPins = indices => {
  const source = pinSource();
  if (!source) return;
  savedPins ??= source.serialize().data;
  const wanted = new Set(indices);
  source.setData({
    ...placePoints,
    features: placePoints.features.filter(feature => wanted.has(feature.properties.i)),
  });
  watchLeaving();
};

export const frameResults = indices => {
  if (!indices.length) return;
  const sheetBox = sheet.getBoundingClientRect();
  let padding = { ...fitPadding(), left: sheetBox.width + 48 };
  if (narrowScreen.matches) {
    const top = (query('.top')?.getBoundingClientRect().bottom ?? 0) + 8;
    padding = {
      top,
      left: 30,
      right: 30,
      bottom: Math.min(sheetBox.height + 24, innerHeight - top - 80),
    };
  }
  clearPadding();
  map.fitBounds(boundsOf(indices.map(i => steder[i])), {
    padding,
    maxZoom: 15,
    duration: reducedMotion.matches ? 0 : 900,
  });
};

export const whenLeft = callback => {
  const watcher = new MutationObserver(() => {
    if (state.view === 'spoerg') return;
    watcher.disconnect();
    callback();
  });
  watcher.observe(sheetContent, { childList: true });
  watcher.observe(sheet, { attributes: true });
};
