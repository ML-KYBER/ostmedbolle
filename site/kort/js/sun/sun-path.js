import { createElement, createSvgElement } from '../core/helpers.js';
import { sunAt, timeAt } from './sun.js';

const EDGE = 18;
const GROUND = 40;
const HIGHEST_SUN = 58;
const HEIGHT = 23;
const POINTS = 60;
const GRAB = 26;
const STEP = 5;

export const createSunPath = ({ onGrab, onMove, onRelease }) => {
  const track = createElement('div', 'solbar-bane');
  const svg = createSvgElement('svg', { 'aria-hidden': 'true' });
  const ground = createSvgElement('path', { class: 'solbar-jord' });
  const arc = createSvgElement('path', { class: 'solbar-bue' });
  const runs = createSvgElement('g');
  const sun = createSvgElement('g', { class: 'solbar-sol' });
  const slider = createElement('input');
  let width = 0;
  let day = null;
  let minutes = 0;
  let sunny = [];
  let offset = 0;

  sun.append(createSvgElement('circle', { class: 'solbar-luft', r: 18 }));
  for (let i = 0; i < 8; i++)
    sun.append(createSvgElement('path', { d: 'M0-13v-3.5', transform: `rotate(${i * 45})` }));
  sun.append(createSvgElement('circle', { r: 9.5 }));
  svg.append(ground, arc, runs, sun);
  Object.assign(slider, { type: 'range', step: STEP });
  slider.setAttribute('aria-label', 'Tidspunkt');
  track.append(slider, svg);

  const xAt = at => EDGE + ((width - 2 * EDGE) * (at - day.rise)) / (day.set - day.rise);
  const yAt = at =>
    GROUND - (Math.max(0, sunAt(timeAt(day.date, at)).altitude) / HIGHEST_SUN) * HEIGHT;
  const minutesAt = x =>
    Math.min(
      day.set,
      Math.max(day.rise, day.rise + ((x - EDGE) / (width - 2 * EDGE)) * (day.set - day.rise)),
    );

  const curve = (from, to) => {
    const points = [];
    for (let i = 0; i <= POINTS; i++) {
      const at = from + ((to - from) * i) / POINTS;
      points.push(`${xAt(at).toFixed(1)},${yAt(at).toFixed(1)}`);
    }
    return `M${points.join('L')}`;
  };

  const placeSun = () =>
    sun.setAttribute(
      'transform',
      `translate(${xAt(minutes).toFixed(1)} ${yAt(minutes).toFixed(1)})`,
    );

  const draw = () => {
    if (!width || !day) return;
    ground.setAttribute('d', `M4,${GROUND}H${width - 4}`);
    arc.setAttribute('d', curve(day.rise, day.set));
    runs.replaceChildren(
      ...sunny.flatMap(([from, to]) => {
        const d = curve(Math.max(from, day.rise), Math.min(to, day.set));
        return ['solbar-kant', 'solbar-lys'].map(name =>
          createSvgElement('path', { class: name, d }),
        );
      }),
    );
    placeSun();
  };

  new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    draw();
  }).observe(track);

  const pointerX = e => e.clientX - track.getBoundingClientRect().left;

  track.addEventListener('pointerdown', e => {
    if (e.button) return;
    e.preventDefault();
    track.setPointerCapture(e.pointerId);
    track.classList.add('holder');
    const x = pointerX(e);
    const distance = xAt(minutes) - x;
    offset = Math.abs(distance) < GRAB ? distance : 0;
    onGrab();
    if (!offset) onMove(minutesAt(x));
  });
  track.addEventListener('pointermove', e => {
    if (track.hasPointerCapture(e.pointerId)) onMove(minutesAt(pointerX(e) + offset));
  });
  track.addEventListener('lostpointercapture', () => {
    track.classList.remove('holder');
    onRelease();
  });
  slider.addEventListener('input', () => {
    onGrab();
    onMove(+slider.value);
  });

  return {
    track,
    slider,
    setDay(next) {
      day = next;
      slider.min = Math.ceil(day.rise / STEP) * STEP;
      slider.max = Math.floor(day.set / STEP) * STEP;
      draw();
    },
    setRuns(next) {
      if (String(next) === String(sunny)) return;
      sunny = next;
      draw();
    },
    setTime(next, text) {
      minutes = next;
      slider.value = Math.round(minutes / STEP) * STEP;
      slider.setAttribute('aria-valuetext', text);
      if (width) placeSun();
    },
  };
};
