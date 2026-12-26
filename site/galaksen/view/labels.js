import { make } from '../../assets/js/core/elements.js';
import * as THREE from '../../assets/three/three.module.min.js';
import { priceText } from '../../assets/js/core/text.js';
import { parts } from './parts.js';

const NEAR_LABELS = 8;
const MIN_FADE = 0.55;
const SUN_RADIUS = 3.6;
const HUD = [
  '.topbar .hjem',
  '.topbar h1',
  '.topbar .sm',
  '.sog',
  '#forslag',
  '#sted',
  '#forklaring',
  '.knapper',
  '.fod',
];

const PLANET_LABEL = { className: 'maerke', above: true, height: 30 };
const RING_LABEL = { className: 'ring-navn', above: false, height: 16 };
const SUN_LABEL = { className: 'ring-navn sol', above: true, height: 26 };

const createLabel = ({ className, above, height }, text) => ({
  node: parts.markers.appendChild(make('span', className, text)),
  above,
  height,
  width: 0,
});

const hide = label => {
  label.node.style.opacity = '0';
};

const overlaps = (a, b) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const fadeIn = (distance, from) => Math.min(1, Math.max(0, (distance - from) / 40));

const fillPlanetLabel = (label, planet) => {
  label.node.dataset.slug = planet.slug;
  label.node.replaceChildren(planet.name);
  if (planet.price != null) label.node.append(make('span', 'maerke-pris', priceText(planet.price)));
  label.width = 0;
};

const createPlacer = () => {
  const taken = [];
  let blockers = [];
  let topLimit = 0;

  const measure = () => {
    blockers = HUD.map(selector => document.querySelector(selector))
      .filter(node => !node.hidden)
      .map(node => node.getBoundingClientRect())
      .filter(box => box.width > 0);
    topLimit = parts.topbar.getBoundingClientRect().bottom;
  };

  const place = (label, x, y, opacity, keep = false) => {
    const { node, above, height } = label;
    if (!label.width) label.width = node.offsetWidth;
    hide(label);
    const top = keep ? Math.max(y, topLimit + 14 + height) : y;
    const box = {
      left: x - label.width / 2,
      right: x + label.width / 2,
      top: above ? top - height : top,
      bottom: above ? top : top + height,
    };
    const isHidden = item => overlaps(box, item);
    if (!keep && (blockers.some(isHidden) || taken.some(isHidden))) return;
    node.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, ${above ? -100 : 0}%)`;
    node.style.opacity = opacity.toFixed(2);
    if (opacity > 0.25) taken.push(box);
  };

  const clear = () => {
    taken.length = 0;
  };

  return { measure, place, clear };
};

export const createLabels = (scene, { planets, rings }, size) => {
  const { measure, place, clear } = createPlacer();
  const screen = planets.map(() => ({ x: 0, y: 0, distance: 0, radius: 0, visible: false }));
  const planetLabels = Array.from({ length: NEAR_LABELS + 1 }, () => createLabel(PLANET_LABEL));
  const ringLabels = rings.map(ring => createLabel(RING_LABEL, ring.name));
  const sunLabel = createLabel(SUN_LABEL, 'Bolle med Ost');
  const point = new THREE.Vector3();
  const spot = { x: 0, y: 0, distance: 0, visible: false };

  const placeSun = () => {
    scene.projectPoint(point.set(0, 0, 0), spot);
    const fade = fadeIn(spot.distance, 30);
    if (!spot.visible || fade === 0) return hide(sunLabel);
    const radius = (size.height * SUN_RADIUS) / (2 * spot.distance * Math.tan(Math.PI / 8));
    place(sunLabel, spot.x, spot.y - radius - 14, fade);
  };

  const placeRing = (ring, i) => {
    scene.projectPoint(point.set(0, 0, ring.radius), spot);
    const fade = fadeIn(spot.distance, 25);
    if (!spot.visible || fade === 0) return hide(ringLabels[i]);
    place(ringLabels[i], spot.x, spot.y + 6, 0.9 * fade);
  };

  const placePlanet = (label, index, selected) => {
    if (index === undefined || !screen[index].visible) return hide(label);
    const { x, y, distance, radius } = screen[index];
    const isSelected = index === selected;
    const fade = isSelected ? 1 : Math.min(0.95, 1.15 - distance / 150);
    if (!isSelected && fade < MIN_FADE) return hide(label);
    if (label.node.dataset.slug !== planets[index].slug) fillPlanetLabel(label, planets[index]);
    label.node.classList.toggle('valgt', isSelected);
    place(label, x, y - Math.max(radius, 4) - 8, fade, isSelected);
  };

  const nearestTo = selected =>
    planets
      .map((_, i) => i)
      .filter(i => screen[i].visible && i !== selected)
      .sort((a, b) => screen[a].distance - screen[b].distance)
      .slice(0, NEAR_LABELS);

  const update = selected => {
    clear();
    screen.forEach((item, i) => scene.projectPlanet(i, item));
    placeSun();
    const nearest = nearestTo(selected);
    const shown = selected >= 0 ? [selected, ...nearest] : nearest;
    if (selected >= 0) placePlanet(planetLabels[0], selected, selected);
    rings.forEach(placeRing);
    planetLabels.forEach((label, slot) => {
      if (selected < 0 || slot > 0) placePlanet(label, shown[slot], selected);
    });
  };

  return { measure, update, screen };
};
