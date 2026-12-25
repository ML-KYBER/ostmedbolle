import { clamp } from '../core/utils.js';
import { COPTER as COPTER_AT } from './chase.js';

const SVG = 'http://www.w3.org/2000/svg';
const CAR = 1.84;
const COPTER = 2.8;
const SEGMENTS = 12;
const BODY = [220, 130];
const COPTER_BODY = [260, 150];
const DEGREES = 57.3;

export const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

const svgEl = (tag, attrs) => {
  const el = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  return el;
};

const picture = (sprite, name, [width, height], className) => {
  const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, class: className });
  svg.append(svgEl('use', { href: `${sprite}#${name}` }));
  return svg;
};

const createRing = () => {
  const ring = svgEl('svg', { viewBox: '0 0 100 100', class: 'jagt-ring' });
  const arc = (from, to) => {
    const at = turn => {
      const angle = (turn - 0.25) * Math.PI * 2;
      return `${(50 + 44 * Math.cos(angle)).toFixed(2)} ${(50 + 44 * Math.sin(angle)).toFixed(2)}`;
    };
    return `M${at(from)}A44 44 0 0 1 ${at(to)}`;
  };
  ring.append(
    svgEl('circle', { cx: 50, cy: 50, r: 44, class: 'jagt-ring-kant' }),
    svgEl('circle', { cx: 50, cy: 50, r: 44, class: 'jagt-ring-bund' }),
  );
  const parts = Array.from({ length: SEGMENTS }, (_, n) =>
    svgEl('path', {
      d: arc((n + 0.12) / SEGMENTS, (n + 0.88) / SEGMENTS),
      class: 'jagt-ring-led',
    }),
  );
  ring.append(...parts);
  return { ring, parts };
};

const nearness = units => {
  if (units < 1.5) return 3;
  if (units < 5) return 2;
  return units < 12 ? 1 : 0;
};

export function createView({ section, strip, walker, sprite, still }) {
  const world = make('div', 'jagt-lag');
  const hud = make('div', 'jagt-hud');
  world.setAttribute('aria-hidden', 'true');
  hud.setAttribute('aria-hidden', 'true');

  const top = make('div', 'jagt-top');
  const row = make('div', 'jagt-stjerner');
  const slots = Array.from({ length: 5 }, () => {
    const slot = make('span', 'jagt-plads');
    slot.append(
      picture(sprite, 'stjerne-tom', [48, 48], 'jagt-tom'),
      picture(sprite, 'stjerne', [48, 48], 'jagt-stjerne'),
    );
    row.append(slot);
    return slot;
  });
  const note = make('p', 'jagt-besked');
  top.append(row, note);
  const edges = ['venstre', 'hoejre'].map(side => {
    const mark = make('div', `jagt-kant ${side}`);
    mark.append(picture(sprite, 'politi-lampe', [40, 24], 'jagt-kant-lampe'), make('i', ''));
    hud.append(mark);
    return { mark, shown: '' };
  });
  hud.append(top);

  const { ring, parts } = createRing();
  let lit = 0;
  const cars = [];
  let size = null;
  let copter = null;
  let noteTimer = 0;

  const measure = () => {
    world.hidden = true;
    const frame = section.getBoundingClientRect();
    const man = walker.getBoundingClientRect();
    const ground = section.querySelector('.gade-jord').getBoundingClientRect().top - frame.top;
    const width = strip.clientWidth;
    const share = parseFloat(getComputedStyle(section).getPropertyValue('--gaa')) / 100 || 0.3;
    const home = width * share;
    const unit = walker.offsetWidth;
    const length = strip.scrollWidth;
    const p = man.left + man.width / 2 - frame.left - home + strip.scrollLeft;
    const chrome = section.querySelector('.by-chip-vaerk')?.getBoundingClientRect();
    const narrow = width < 768;
    const short = section.clientHeight <= 448;
    const below = chrome ? chrome.bottom - frame.top : unit;
    const ceiling = short ? unit * 0.3 : below + unit * (narrow ? 1.55 : 0.25);
    const tall = ((COPTER * unit) / COPTER_BODY[0]) * COPTER_BODY[1];
    const roof = Math.max(unit * 0.2, Math.min(ceiling, ground - unit * 1.6 - tall));
    size = { width, home, unit, ground, roof, tall, p };
    world.style.width = `${length}px`;
    for (const layer of [world, hud]) {
      layer.style.setProperty('--u', `${unit}px`);
      layer.style.setProperty('--gulv', `${ground}px`);
      layer.style.setProperty('--straale', `${Math.max(unit, ground - roof - tall * 0.9)}px`);
    }
    world.hidden = false;
    return size;
  };

  const addCar = () => {
    const el = make('div', 'jagt-bil');
    const body = make('div', 'jagt-vogn');
    const tilt = make('div', 'jagt-fjeder');
    const wheels = ['bag', 'for'].map(name =>
      picture(sprite, 'politi-hjul', [40, 40], `jagt-hjul ${name}`),
    );
    tilt.append(
      picture(sprite, 'politi-lygte', [200, 90], 'jagt-lygte'),
      picture(sprite, 'politibil', BODY, 'jagt-krop'),
      picture(sprite, 'politi-lampe', [40, 24], 'jagt-lampe'),
      picture(sprite, 'politi-blink', [120, 90], 'jagt-blink'),
      picture(sprite, 'politi-skilt', BODY, 'jagt-skilt'),
    );
    body.append(tilt, ...wheels);
    el.append(body);
    world.append(el);
    cars.push({ el, body, tilt, wheels, face: 0, turn: 0, lean: 0, speed: 0, seen: true });
  };

  const drawCar = (view, car, index, dt, scroll) => {
    const { unit, home, width } = size;
    const onScreen = home + car.x - scroll;
    const seen = onScreen > -unit * 5 && onScreen < width + unit * 5;
    if (seen !== view.seen) view.el.classList.toggle('vaek', !seen);
    view.seen = seen;
    if (car.face !== view.face) {
      view.face = car.face;
      view.body.classList.toggle('mod-venstre', car.face < 0);
    }
    const push = ((car.v - view.speed) * car.face) / (unit * Math.max(dt, 0.004));
    view.speed = car.v;
    view.lean += (clamp(-push * 0.28, -4, 5) - view.lean) * Math.min(1, dt * 11);
    if (!seen) return;
    const scale = (CAR * unit) / BODY[0];
    view.turn = (view.turn + (car.v * car.face * dt * DEGREES) / (20 * scale)) % 360;
    view.el.style.transform = `translate3d(${(home + car.x).toFixed(1)}px,${index * 3}px,0)`;
    view.tilt.style.transform = `rotate(${view.lean.toFixed(2)}deg)`;
    for (const wheel of view.wheels) wheel.style.transform = `rotate(${view.turn.toFixed(0)}deg)`;
  };

  const addCopter = () => {
    const el = make('div', 'jagt-heli');
    const light = make('div', 'jagt-lys');
    light.append(picture(sprite, 'heli-lys', [200, 400], 'jagt-straale'), make('i', 'jagt-plet'));
    light.firstChild.setAttribute('preserveAspectRatio', 'none');
    const body = make('div', 'jagt-flyver');
    body.append(
      picture(sprite, 'helikopter', COPTER_BODY, 'jagt-krop'),
      picture(sprite, 'heli-rotor', [240, 20], 'jagt-rotor'),
      picture(sprite, 'heli-hale', [40, 40], 'jagt-hale'),
    );
    el.append(light, body);
    world.append(el);
    copter = { el, light, body, x: null, v: 0, age: 0, face: -1 };
  };

  const drawCopter = (runner, speed, dt) => {
    const { unit, home, roof, tall, ground } = size;
    if (copter.x === null) copter.x = runner - unit * 9;
    copter.age += dt;
    const goal = runner + Math.sin(copter.age * 0.75) * unit * 0.9 - speed * 0.12;
    copter.v += ((goal - copter.x) * 7 - (copter.v - speed) * 4.6) * dt;
    copter.x += copter.v * dt;
    const drop = Math.max(0, 1 - copter.age / 1.5) ** 2 * (roof + tall * 1.4);
    const y = roof - drop + Math.sin(copter.age * 1.9) * unit * 0.06;
    const pace = copter.v / unit;
    if (Math.abs(pace) > 1.6 && Math.sign(pace) !== copter.face) {
      copter.face = Math.sign(pace);
      copter.body.classList.toggle('mod-hoejre', copter.face > 0);
    }
    const reach = ground - roof - tall * 0.9;
    const aim = clamp(Math.atan2(copter.x - runner, Math.max(reach, unit)) * DEGREES, -32, 32);
    const tilt = clamp(pace * 1.1, -9, 9);
    const x = (home + copter.x).toFixed(1);
    copter.el.style.transform = `translate3d(${x}px,${y.toFixed(1)}px,0) rotate(${tilt.toFixed(2)}deg)`;
    copter.light.style.transform = `rotate(${(aim - tilt).toFixed(2)}deg)`;
  };

  const drawEdges = (chasing, scroll) => {
    const { unit, home, width } = size;
    edges.forEach((edge, n) => {
      const side = n ? 1 : -1;
      const border = n ? width + unit * 0.7 : -unit * 0.7;
      let nearest = Infinity;
      for (const car of chasing) {
        const out = (home + car.x - scroll - border) * side;
        if (out > 0 && car.face === -side) nearest = Math.min(nearest, out / unit);
      }
      const strength = nearness(nearest);
      if (edge.shown === strength) return;
      edge.shown = strength;
      edge.mark.dataset.naer = String(strength);
    });
  };

  const fill = amount => {
    const next = Math.min(SEGMENTS, Math.ceil(amount * SEGMENTS - 0.05));
    if (next === lit) return;
    ring.classList.toggle('vist', next > 0);
    parts.forEach((part, n) => part.classList.toggle('fuld', n < next));
    lit = next;
  };

  const say = (text, stay = 3200) => {
    clearTimeout(noteTimer);
    note.textContent = text;
    note.classList.add('vist');
    noteTimer = setTimeout(() => note.classList.remove('vist'), stay);
  };

  const officers = runner => {
    ring.classList.remove('vist');
    for (const side of [-1, 1]) {
      const el = make('div', `jagt-betjent${side > 0 ? ' mod-venstre' : ''}`);
      const pop = make('div', '');
      pop.append(picture(sprite, 'betjent', [140, 190], ''));
      el.append(pop);
      el.style.transform = `translate3d(${(size.home + runner + side * size.unit * 1.3).toFixed(1)}px,0,0)`;
      world.append(el);
    }
  };

  return {
    measure,
    say,
    officers,
    show() {
      strip.append(world);
      section.append(hud);
      walker.append(ring);
    },
    star(count, full) {
      slots.forEach((slot, n) => slot.classList.toggle('fuld', n < count));
      row.classList.toggle('alvor', full);
    },
    fadeCars() {
      for (const { el } of cars) el.animate({ opacity: [0, 1] }, { duration: 500 });
    },
    render(state, dt, runner, scroll) {
      while (cars.length < state.cars.length) addCar();
      state.cars.forEach((car, n) => drawCar(cars[n], car, n, dt, scroll));
      if (still) return;
      if (!copter && state.t >= COPTER_AT) addCopter();
      if (copter) drawCopter(runner, state.speed, dt);
      drawEdges(state.cars, scroll);
      fill(state.fill);
    },
    dispose() {
      clearTimeout(noteTimer);
      world.remove();
      hud.remove();
      ring.remove();
    },
  };
}
