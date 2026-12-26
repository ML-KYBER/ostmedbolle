import * as THREE from '../../assets/three/three.module.min.js';
import { longDate, oneDecimal, priceText } from '../../assets/js/core/text.js';
import { cardParts, isCompact, layoutOf, parts } from './parts.js';

const SWIPE_PIXELS = 56;
const CARD_GAP = 16;

const { wrap, card, legend, legendButton, bottom } = parts;

const topOf = node => node.getBoundingClientRect().top;

const fillCard = planet => {
  cardParts.name.textContent = planet.name;
  cardParts.district.textContent = planet.district;
  cardParts.score.textContent = `BMO-score ${oneDecimal(planet.score)}`;
  cardParts.price.textContent = priceText(planet.price);
  cardParts.cheese.textContent = planet.cheese ?? 'ikke oplyst';
  cardParts.date.textContent = longDate(planet.date);
  cardParts.map.href = `/kort/#${planet.slug}`;
  cardParts.review.hidden = !planet.instagram;
  if (planet.instagram) cardParts.review.href = planet.instagram;
};

const portraitShift = height => {
  const tops = [...bottom.children]
    .filter(child => child !== legend && child.getBoundingClientRect().height > 0)
    .map(topOf);
  const shift = Math.max(0, (height - Math.min(...tops)) / 2);
  if (shift === 0 || legend.hidden) return shift;
  const legendTop = topOf(legend);
  return legendTop > 0 ? Math.max(shift, (height - legendTop) / 2) : shift;
};

export const createSheets = ({ planets, scene, controls, labels, size, stopTour, wake }) => {
  const point = new THREE.Vector3();
  let selected = -1;
  let viewBefore = null;

  const updateShift = () => {
    document.body.dataset.ark = card.hidden && legend.hidden ? '' : 'aaben';
    labels.measure();
    wake();
    if (layoutOf() === 'portrait') scene.setShift(0, portraitShift(size.height));
    else scene.setShift(card.hidden ? 0 : (card.getBoundingClientRect().width + CARD_GAP) / 2, 0);
  };

  const clear = () => {
    selected = -1;
    controls.stopFollowing();
    wrap.dataset.valgt = '';
    scene.setSelected(-1);
    card.hidden = true;
    updateShift();
    history.replaceState(null, '', location.pathname + location.search);
  };

  const setLegend = open => {
    legend.hidden = !open;
    legendButton.setAttribute('aria-expanded', String(open));
    if (open && isCompact() && selected >= 0) {
      stopTour();
      clear();
      wrap.dataset.visning = 'fri';
    }
    updateShift();
  };

  const select = index => {
    if (selected < 0) viewBefore = controls.snapshot();
    selected = index;
    const planet = planets[index];
    wrap.dataset.valgt = planet.slug;
    wrap.dataset.visning = 'valgt';
    scene.setSelected(index);
    fillCard(planet);
    card.hidden = false;
    if (isCompact() && !legend.hidden) setLegend(false);
    updateShift();
    scene.planetPosition(index, point);
    controls.flyTo(point, planet.radius * 6 + 5);
    history.replaceState(null, '', `${location.pathname}${location.search}#${planet.slug}`);
  };

  const follow = () => {
    if (selected < 0) return;
    scene.planetPosition(selected, point);
    controls.follow(point);
  };

  const close = () => {
    stopTour();
    clear();
    wrap.dataset.visning = 'fri';
  };

  const returnToView = () => {
    if (viewBefore) controls.restore(viewBefore);
    viewBefore = null;
  };

  return {
    select,
    clear,
    close,
    follow,
    returnToView,
    setLegend,
    updateShift,
    selected: () => selected,
  };
};

export const closeOnSwipe = (sheet, close) => {
  const grip = sheet.querySelector('.greb');
  let from = null;
  const move = y => {
    if (from === null || y - from < SWIPE_PIXELS || sheet.scrollTop > 0) return;
    from = null;
    close();
  };
  const release = () => {
    from = null;
  };
  const passive = { passive: true };
  sheet.addEventListener('touchstart', event => (from = event.touches[0].clientY), passive);
  sheet.addEventListener('touchmove', event => move(event.touches[0].clientY), passive);
  sheet.addEventListener('touchend', release);
  grip.addEventListener('pointerdown', event => {
    from = event.clientY;
    grip.setPointerCapture(event.pointerId);
  });
  grip.addEventListener('pointermove', event => move(event.clientY));
  grip.addEventListener('pointerup', release);
};
