import { wornHat } from '../../assets/js/kiosk/hats.js';
import { built, isDone, sea } from '../game/state.js';
import { el, calm } from '../cards/dom.js';
import { SEATED, createActors } from './actors.js';
import { createCall } from './call.js';
import { createCaptain } from './captain.js';
import { createCamera } from './camera.js';
import { createErrands } from './errands.js';
import { createFlight } from './flight.js';
import { createFrame } from './frame.js';
import { createInput } from './input.js';
import { createGull, createSmoke } from './life.js';
import { createScene } from './scene.js';
import { createSkyButton } from './sky-button.js';
import { createStops, nearStop, STOPS } from './stops.js';
import { createView } from './view.js';
import { createWalking } from './walking.js';

const HOP = 0.8;
const LANDINGS = {
  by: { at: 1180, facing: 1, from: { x: 940, up: 430 }, arc: 90 },
  hav: { at: 1430, facing: -1, from: SEATED, arc: 130 },
};
const CARD_KEYS = { k: 'kort', b: 'bog' };

const stopOf = id => STOPS.find(stop => stop.id === id);

const wireHands = quay => {
  const { state, root, world, view, scene, walking, captain, errands, play } = quay,
    { hero } = walking;
  quay.stops = createStops(world, view, {
    layer: scene.layers.bag,
    onChoose: errands.choose,
    onFocus: stop => (state.focused = stop),
  });
  quay.sky = createSkyButton(quay.stops.nav, view);
  quay.call = createCall(scene.layers.folk, view, {
    onShout: () => play('tale', { who: 'kaptajn' }),
    onFetch: () => !quay.quiet() && errands.choose(stopOf('kaptajn')),
  });
  for (const [id, button] of quay.stops.buttons) {
    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') state.hovered = id;
    });
    button.addEventListener('pointerleave', () => (state.hovered = null));
  }
  quay.interrupt = () => {
    if (captain.talking && !captain.telling) captain.hush();
    return !captain.talking;
  };
  quay.input = createInput(root, view, {
    onHold(x) {
      if (!state.casting && quay.interrupt()) walking.go(x);
    },
    onTap(x, y) {
      if (state.casting || captain.talking) return;
      const onHero = Math.abs(x - hero.x) < 62 && y > 560 - hero.up && y < 730 - hero.up;
      if (onHero) walking.jump();
      else walking.go(x);
    },
    onRelease: () => walking.stop(),
    onJump: () => !state.casting && walking.jump(),
    onUse() {
      const stop = nearStop(hero.x);
      if (stop) errands.visit(stop.id);
    },
    onKey(key) {
      if (!state.casting && CARD_KEYS[key]) quay.onOpen(CARD_KEYS[key]);
    },
  });
};

const build = options => {
  const { host, night, still, sound } = options,
    play = (name, detail) => sound.play(name, detail),
    world = el('div', { class: 'kaj-verden' }),
    root = el('div', { class: `kaj${night ? ' nat' : ''}`, hidden: true }, world);
  host.append(root);
  const view = createView(root, world),
    scene = createScene(world, view),
    actors = createActors(scene.layers, view, wornHat()),
    quay = {
      ...options,
      play,
      quiet: () => still || calm(),
      world,
      root,
      view,
      scene,
      actors,
      gull: createGull(scene.layers.folk, view, play),
      smoke: createSmoke(scene.layers.skib, view),
      camera: createCamera(view),
      walking: createWalking({ sound: play, onArrive: id => quay.errands.visit(id) }),
      captain: createCaptain({
        onPose(pose) {
          actors.pose(pose);
          if (pose !== 'kaptajn') play('tale', { who: 'kaptajn' });
        },
        onSky: () => quay.sky.call(),
      }),
      state: {
        active: false,
        casting: false,
        greeted: false,
        home: false,
        focused: null,
        hovered: null,
        night,
      },
    };
  quay.flight = createFlight(quay.walking.hero);
  quay.errands = createErrands(quay);
  wireHands(quay);
  quay.frame = createFrame(quay);
  return quay;
};

export const createQuay = options => {
  const quay = build(options),
    { state, root, view, scene, actors, gull, smoke, camera, walking, flight, captain } = quay,
    { errands, sky, call, input, frame, play, quiet } = quay,
    { hero } = walking;

  const refresh = () => {
    if (!state.active) return;
    const flags = scene.refresh({ night: state.night, built: built(), done: sea().done });
    actors.dress(sea().wear);
    smoke(flags.has('roeg'));
    root.classList.toggle('vaagen', isDone('fyr'));
    root.classList.toggle('sover', !isDone('fyr'));
    sky.refresh();
    view.draw();
  };

  const measure = () => {
    if (!state.active) return;
    view.measure();
    if (state.casting) camera.cut();
    actors.paint(hero);
    gull.paint();
  };
  const watch = new ResizeObserver(measure);

  const news = [
    ['hav:skift', refresh],
    ['ost:skift', refresh],
    ['hat:skift', () => actors.setHat(wornHat())],
  ];

  const land = ({ at, facing, from, arc }) => {
    walking.put(at);
    hero.facing = facing;
    refresh();
    view.measure();
    camera.jump(hero);
    if (!quiet()) {
      const then = () => play('plask', { size: 0.1 });
      flight.start({ from, to: { x: at, up: 0 }, seconds: HOP, arc, then });
      Object.assign(hero, from);
    }
    actors.paint(hero);
  };

  return {
    enter({ from, silent = false }) {
      if (state.active) return;
      call.reset();
      flight.stop();
      Object.assign(state, {
        active: true,
        casting: false,
        greeted: silent,
        home: from === 'hav',
        focused: null,
      });
      root.hidden = false;
      root.classList.remove('stille', 'sejler');
      root.classList.toggle('ro', quiet());
      actors.aboard(false);
      actors.pose('kaptajn');
      gull.show(true);
      land(LANDINGS[from]);
      input.listen();
      watch.observe(root);
      for (const [type, listener] of news) document.addEventListener(type, listener);
      frame.start();
    },

    leave() {
      state.active = false;
      frame.stop();
      captain.drop();
      input.silence();
      watch.disconnect();
      for (const [type, listener] of news) document.removeEventListener(type, listener);
      root.hidden = true;
    },

    setNight(on) {
      state.night = on;
      root.classList.toggle('nat', on);
      refresh();
    },

    sail: () => errands.choose(stopOf('jolle')),
  };
};
