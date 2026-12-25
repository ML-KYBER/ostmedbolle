import { compactLayout } from '../core/config.js';
import { root } from '../core/dom.js';
import { loadScene, sceneOf } from './scenes/index.js';
import { wornHat } from '../kiosk/hats.js';
import {
  hushTown,
  makeCamera,
  openDoor,
  pointOn,
  pushTown,
  releaseTown,
  stepIn,
} from './town.js';
import { comeToRest } from '../town/still.js';

const SLOW_PAGE = 6000;
const DOUBLE_TAP = 450;
const LEAD = 60;
const RUSH = 3;
const HOME = 1.5;
const CANCEL = 2.2;
const CLOSE = 1.6;
const PASS_KEYS = ['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock'];
const door = () => window.bmoDoor;

let trip = null;
let shown = null;
const fetched = new Set();

export const onTrip = () => trip !== null;
export { sceneOf };

const makeClock = from => {
  const waits = new Set();
  let start = performance.now();
  let base = from;
  let rate = 1;
  const now = () => base + (performance.now() - start) * rate;
  const arm = one => {
    clearTimeout(one.timer);
    one.timer = setTimeout(
      () => {
        waits.delete(one);
        one.act();
      },
      Math.max(0, (one.time - now()) / rate),
    );
  };
  return {
    now,
    when(time, act) {
      const one = { time, act };
      waits.add(one);
      arm(one);
    },
    speed(next) {
      base = now();
      start = performance.now();
      rate = next;
      waits.forEach(arm);
    },
    stop() {
      for (const one of waits) clearTimeout(one.timer);
      waits.clear();
    },
  };
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const frames = () =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

export function prepareDoor(link) {
  const id = sceneOf(link);
  if (!id) return;
  loadScene(id).catch(() => {});
  if (link.tagName !== 'A' || fetched.has(link.href)) return;
  if (!navigator.connection || navigator.connection.saveData) return;
  fetched.add(link.href);
  const hint = document.createElement('link');
  hint.rel = 'prefetch';
  hint.href = link.href;
  document.head.append(hint);
}

const finish = run => {
  run.clock?.stop();
  stopListening();
  clearTimeout(run.slow);
  run.layer?.remove();
  releaseTown(run.push);
  run.doorway?.clear();
  for (const undo of run.undo.reverse()) undo();
  root.classList.remove('husintro');
  if (trip === run) trip = null;
  comeToRest();
};

const openCard = async run => {
  run.phase = 'gone';
  stopListening();
  releaseTown(run.push);
  run.push = null;
  run.show();
  if (run.layer.node.showPopover) {
    run.layer.node.hidePopover();
    run.layer.node.showPopover();
  }
  if (!(await run.layer.open())) return;
  finish(run);
  shown = run;
};
const go = run => {
  if (run.phase !== 'in') return;
  run.phase = 'gone';
  stopListening();
  run.scene.t0 = Date.now() - run.clock.now();
  run.scene.hurry = run.rushed === true;
  door().keep(door().ENTER, run.scene);
  location.assign(run.link.href);
  run.slow = setTimeout(comeOutOfDoor, SLOW_PAGE);
};

const skip = run => {
  if (run.rushed || run.phase === 'gone') return;
  if (run.phase === 'in' && (!run.clock || run.clock.now() < DOUBLE_TAP)) return;
  run.rushed = true;
  if (run.phase === 'in') {
    run.clock.speed(RUSH);
  }
  for (const part of [run.layer, run.push, run.doorway]) part?.rush(RUSH);
};
const wind = (run, from, rate) => {
  run.push?.backward(from, rate);
  run.doorway.backward(from, rate);
  return run.layer ? run.layer.rewind(from, rate) : sleep(from / rate);
};
const cancel = async run => {
  if (run.phase !== 'in') return;
  run.phase = 'out';
  stopListening();
  const from = run.clock ? run.clock.now() : 500;
  run.clock?.stop();
  await wind(run, from, CANCEL);
  finish(run);
};

const onKey = event => {
  if (!trip || event.repeat || PASS_KEYS.includes(event.key)) return;
  if (trip.phase === 'in') {
    event.preventDefault();
    event.stopPropagation();
  }
  if (event.key === 'Escape' && trip.phase === 'in') cancel(trip);
  else skip(trip);
};
const onPointer = () => trip && skip(trip);
const listen = () => {
  addEventListener('keydown', onKey, true);
  addEventListener('pointerdown', onPointer, true);
};
const stopListening = () => {
  removeEventListener('keydown', onKey, true);
  removeEventListener('pointerdown', onPointer, true);
};

const place = (run, layer) => {
  document.body.append(layer.node);
  if (!run.show || !layer.node.showPopover) return;
  layer.node.popover = 'manual';
  layer.node.showPopover();
};

const stage = async (run, { scene, art, kit }) => {
  const view = {
    width: innerWidth,
    height: innerHeight,
    compact: compactLayout.matches,
    upright: innerHeight > innerWidth,
    night: root.classList.contains('dark'),
    at: kit.pace(compactLayout.matches),
    on: point => pointOn(run.item, point),
  };
  const camera = makeCamera(scene.camera(view));
  const set = kit.createSet({
    ...view,
    art,
    camera,
    item: run.item,
    hat: wornHat(),
    seed: scene.seed,
  });
  const plan = scene.stage(set, view);
  run.scene = {
    hus: scene.id,
    side: run.link.pathname,
    keyboard: run.keyboard,
    w: view.width,
    h: view.height,
    camera,
    moveIn: 'main',
    ...plan,
    ...set.result(plan.open),
  };
  await new Promise(requestAnimationFrame);
  if (run.phase !== 'in') return;
  run.layer = door().mount(run.scene);
  run.push = pushTown(camera, view.compact);
  place(run, run.layer);
  run.clock = makeClock(-LEAD);
  run.push.forward(-LEAD);
  run.layer.start(-LEAD);
  if (run.show) run.clock.when(run.scene.open, () => openCard(run));
  else run.clock.when(run.scene.cut, () => go(run));
};
const skipFilm = run => {
  if (run.phase !== 'in') return;
  finish(run);
  if (run.show) run.show();
  else location.assign(run.link.href);
};

const leaveStreet = run => {
  root.classList.add('husintro');
  const leaf = openDoor(run.item);
  const walk = stepIn(run.item);
  run.doorway = door().player([...leaf.moves, ...walk.moves]);
  run.undo.push(leaf.undo, walk.undo, hushTown(run.item));
};
const newRun = (item, link, options) => ({
  item,
  link,
  keyboard: false,
  phase: 'in',
  ...options,
  undo: [],
});

export function diveIntoDoor(item, link, options = {}) {
  if (trip) return false;
  const run = (trip = newRun(item, link, options));
  leaveStreet(run);
  run.doorway.forward(0);
  listen();
  loadScene(sceneOf(link))
    .then(made => run.phase === 'in' && stage(run, made))
    .catch(() => skipFilm(run));
  return true;
}

const forget = run => {
  if (!run.show) door().drop(door().LEAVE);
  if (document.activeElement === run.link && !run.link.matches(':focus-visible')) run.link.blur();
};
const hold = run => {
  run.layer.hold();
  for (const part of [run.push, run.doorway]) {
    part.backward(run.scene.open, 1);
    part.pause();
  }
};
const comeHome = async run => {
  clearTimeout(run.slow);
  run.clock?.stop();
  if (!run.layer || !door().fits(run.scene)) return finish(run);
  hold(run);
  await frames();
  await wind(run, run.scene.open, run.show ? CLOSE : HOME);
  finish(run);
  if (run.keyboard) run.link.focus({ preventScroll: true });
};
export function comeOutOfDoor() {
  if (!trip || trip.phase === 'out') return;
  trip.phase = 'out';
  listen();
  forget(trip);
  comeHome(trip);
}

const standInside = run => {
  if (!run.doorway) leaveStreet(run);
  run.push = pushTown(run.scene.camera, compactLayout.matches);
  hold(run);
};
export function returnFromHouse(item, link, options = {}) {
  const layer = door().back;
  if (trip || !layer) return comeOutOfDoor();
  door().back = null;
  trip = newRun(item, link, { ...options, phase: 'gone', layer, scene: layer.scene });
  standInside(trip);
  root.classList.remove('fra-hus-ud');
  frames().then(comeOutOfDoor);
}

export function leaveCard(link, shut) {
  if (trip?.leaving) return true;
  const halfway = trip?.show && trip.phase === 'gone';
  const last = trip ? halfway && trip : shown;
  if (!last || last.link !== link || !door().fits(last.scene)) return false;
  shown = null;
  const run = halfway ? trip : newRun(last.item, link, { scene: last.scene });
  Object.assign(run, { phase: 'close', leaving: true, rushed: false, show: shut });
  if (!halfway) {
    trip = run;
    root.classList.add('husintro');
    run.layer = door().mount(run.scene);
    run.layer.start(run.scene.open);
    place(run, run.layer);
  }
  listen();
  run.layer.cover(CLOSE).then(() => {
    shut();
    standInside(run);
    run.rushed = false;
    comeOutOfDoor();
  });
  return true;
}

addEventListener(
  'click',
  event => {
    if (!trip || !event.isTrusted || (trip.show && trip.phase === 'gone')) return;
    event.preventDefault();
    event.stopPropagation();
  },
  true,
);
addEventListener('pagereveal', event => {
  if (!trip || !event.viewTransition) return;
  event.viewTransition.ready.catch(() => {});
  event.viewTransition.skipTransition();
});
addEventListener('pagehide', () => clearTimeout(trip?.slow));
