import { wornHat } from '../../assets/js/kiosk/hats.js';
import { built, isDone, sea } from '../game/state.js';
import { el, calm } from '../cards/dom.js';
import { cardOpen } from '../cards/card.js';
import { dialogueOpen } from '../../assets/js/town/dialogue.js';
import { SEATED, createActors } from './actors.js';
import { createArrows } from './arrows.js';
import { createCall } from './call.js';
import { createCaptain, newsFor } from './captain.js';
import { createCamera } from './camera.js';
import { createErrands } from './errands.js';
import { followFinger } from './finger.js';
import { createFlight } from './flight.js';
import { createFrame } from './frame.js';
import { followKeys, followWheel } from './input.js';
import { createGull, createSmoke } from './life.js';
import { createScene } from './scene.js';
import { createSkyButton } from './sky-button.js';
import { createStops, nearStop, STOPS } from './stops.js';
import { createView } from './view.js';
import { createWalking } from './walking.js';

const HOP = 0.8;
const LANDINGS = {
  by: { at: 1240, facing: 1, from: { x: 1000, up: 430 }, arc: 90 },
  hav: { at: 1392, facing: 1, from: SEATED, arc: 130, sits: 0.5 },
};
const CARD_KEYS = { k: 'kort', m: 'kort', b: 'bog' };

const stopOf = id => STOPS.find(stop => stop.id === id);

const walkWithFocus = ({ state, walking, blocked }) => ({
  onFocus(stop) {
    state.focused = stop;
    if (stop && !blocked()) walking.go(stop.at);
  },
});

const wireThings = quay => {
  const { state, view, world, scene, errands, play, quiet } = quay;
  quay.stops = createStops(world, view, {
    layer: scene.layers.bag,
    onChoose: errands.choose,
    ...walkWithFocus(quay),
  });
  const { buttons, nav } = quay.stops;
  quay.sky = createSkyButton(nav, view);
  quay.call = createCall(buttons.get('kaptajn'), view, {
    onShout: () => play('talk', { who: 'kaptajn' }),
    onFetch: () => !quiet() && errands.choose(stopOf('kaptajn')),
  });
  for (const [id, button] of buttons) {
    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') state.hovered = id;
    });
    button.addEventListener('pointerleave', () => (state.hovered = null));
  }
};

const wireHands = quay => {
  const { root, view, walking, errands, blocked, quiet } = quay;
  const { hero } = walking;
  const { nav } = quay.stops;
  const hands = { nav, walking, blocked, quiet };
  quay.arrows = createArrows(root, hands);
  const forgetFinger = followFinger(root, view, {
    ...hands,
    onTap(event) {
      const box = root.getBoundingClientRect();
      const x = view.worldX(event.clientX - box.left);
      const y = view.worldY(event.clientY - box.top);
      const onHero = Math.abs(x - hero.x) < 62 && y > 560 - hero.up && y < 730 - hero.up;
      if (onHero) walking.jump();
      else walking.go(x);
    },
  });
  const letWheelRoll = followWheel(root, view, { ...hands, awake: () => quay.frame.awake() });
  quay.forgetHands = () => {
    forgetFinger();
    letWheelRoll();
  };
  followKeys(nav, {
    ...hands,
    onUse() {
      const stop = nearStop(hero.x);
      if (stop) errands.choose(stop);
    },
    onKey: key => CARD_KEYS[key] && quay.onOpen(CARD_KEYS[key]),
  });
  addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (quay.captain.talking && !dialogueOpen()) errands.interrupt();
  });
};

const build = options => {
  const { host, night, still, sound } = options;
  const play = (name, detail) => sound.play(name, detail);
  const world = el('div', { class: 'kaj-verden' });
  const root = el('div', { class: `kaj${night ? ' nat' : ''}`, hidden: true }, world);
  host.append(root);
  const view = createView(root, world);
  const scene = createScene(world, view);
  const actors = createActors(scene.layers, view, wornHat());
  const quay = {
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
    walking: createWalking({
      sound: play,
      onArrive: id => quay.errands.visit(id),
      onExit() {
        play('paper');
        quay.onLeave();
      },
    }),
    captain: createCaptain({
      onPose: actors.pose,
      onSpeak: () => play('talk', { who: 'kaptajn' }),
      onSky: () => quay.sky.call(),
    }),
    state: {
      active: false,
      casting: false,
      greeted: false,
      telling: false,
      home: false,
      focused: null,
      hovered: null,
      news: '',
      night,
    },
  };
  quay.flight = createFlight(quay.walking.hero);
  quay.blocked = () =>
    !quay.state.active ||
    quay.state.casting ||
    quay.captain.talking ||
    cardOpen() ||
    dialogueOpen();
  quay.errands = createErrands(quay);
  wireThings(quay);
  wireHands(quay);
  quay.frame = createFrame(quay);
  return quay;
};

export const createQuay = options => {
  const quay = build(options);
  const { state, root, view, scene, actors, gull, smoke, camera, walking, flight, captain } = quay;
  const { errands, sky, call, frame, forgetHands, play, quiet } = quay;
  const { hero } = walking;

  const refresh = () => {
    if (!state.active) return;
    const flags = scene.refresh({ night: state.night, built: built(), done: sea().done });
    actors.dress(sea().wear);
    smoke(flags.has('roeg'));
    root.classList.toggle('vaagen', isDone('fyr'));
    root.classList.toggle('sover', !isDone('fyr'));
    sky.refresh();
    state.news = newsFor(state.home);
    view.draw();
  };

  const measure = () => {
    if (!state.active) return;
    view.measure();
    call.measure();
    if (state.casting) camera.cut();
    actors.paint(hero);
    gull.paint();
  };
  const watch = new ResizeObserver(measure);

  const news = [
    ['sea:change', refresh],
    ['cheese:change', refresh],
    ['hat:change', () => actors.setHat(wornHat())],
  ];

  /** From the sea he sits in the boat until the picture has faded over, and then hops ashore. */
  const land = ({ at, facing, from, arc, sits = 0 }) => {
    walking.put(at);
    hero.facing = facing;
    refresh();
    view.measure();
    camera.jump(at);
    if (!quiet()) {
      if (sits) {
        actors.aboard(true);
        camera.cut();
      }
      const off = () => {
        actors.aboard(false);
        camera.toHero(at, HOP);
        play('hop');
      };
      const then = () => play('land');
      flight.start({ from, to: { x: at, up: 0 }, seconds: HOP, arc, wait: sits, off, then });
      Object.assign(hero, from);
    }
    actors.paint(hero);
  };

  return {
    enter({ from, silent = false }) {
      if (state.active) return;
      call.reset();
      forgetHands();
      flight.stop();
      Object.assign(state, {
        active: true,
        casting: false,
        greeted: silent,
        telling: false,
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
      watch.observe(root);
      for (const [type, listener] of news) document.addEventListener(type, listener);
      frame.start();
    },

    leave() {
      state.active = false;
      frame.stop();
      captain.drop();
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

    get casting() {
      return state.casting;
    },
  };
};
