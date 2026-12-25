import { wornHat } from '../../assets/js/kiosk/hats.js';
import { dayKey } from '../game/daily.js';
import { QUAY } from '../game/lines.js';
import { built, freightStep, isDone, loadFreight, meetCaptain, sea } from '../game/state.js';
import { el, calm } from '../cards/dom.js';
import { cardOpen } from '../cards/card.js';
import { SEATED, createActors } from './actors.js';
import { createCall } from './call.js';
import { createCaptain } from './captain.js';
import { createCamera } from './camera.js';
import { createInput } from './input.js';
import { createGull, createSmoke } from './life.js';
import { createScene } from './scene.js';
import { createSkyButton } from './sky-button.js';
import { createStops, nearStop, STOPS } from './stops.js';
import { createView } from './view.js';
import { createWalking } from './walking.js';

const HOP = 0.8;
const BOARD = 0.6;
const SETTLE = 450;
const WAVE = 0.55;

export function createQuay({
  host,
  night = false,
  still = false,
  hat,
  sound,
  onOpen,
  onCastOff,
  onReady,
  onLeave,
}) {
  const quiet = () => still || calm(),
    play = (name, options) => sound?.play?.(name, options),
    world = el('div', { class: 'kaj-verden' }),
    root = el('div', { class: `kaj${night ? ' nat' : ''}`, hidden: true }, world);
  host.append(root);

  const view = createView(root, world),
    scene = createScene(world, view),
    actors = createActors(scene.layers, view, hat === undefined ? wornHat() : hat),
    gull = createGull(scene.layers.folk, view, play),
    smoke = createSmoke(scene.layers.skib, view),
    camera = createCamera(view);
  let active = false,
    frame = 0,
    last = 0,
    dark = night,
    flight = null,
    casting = false,
    greeted = false,
    home = false,
    focused = null,
    hovered = null,
    clock = 0,
    lastPoint = 0;

  const walking = createWalking({ sound: play, onArrive: id => open(id) });
  const captain = createCaptain({
    onPose: pose => {
      actors.pose(pose);
      if (pose !== 'kaptajn') play('tale', { who: 'kaptajn' });
    },
    onSky: () => sky.call(),
  });

  const refresh = () => {
    const state = { night: dark, built: built(), done: sea().done };
    const flags = scene.refresh(state);
    actors.dress(sea().wear);
    smoke(flags.has('roeg'));
    root.classList.toggle('vaagen', isDone('fyr'));
    root.classList.toggle('sover', !isDone('fyr'));
    sky.refresh();
    view.draw();
  };

  const castOff = freight => {
    if (casting) return;
    casting = true;
    captain.drop();
    walking.stop();
    input.release();
    stops.light(null);
    const aboard = freight || freightStep(dayKey()) === 'om-bord';
    onCastOff?.({ freight: aboard });
    const settle = () => {
      actors.aboard(true);
      root.classList.add('sejler');
      play('sejl');
      setTimeout(
        () => {
          if (!casting || !active) return;
          root.classList.add('stille');
          gull.show(false);
          camera.cut();
          onReady?.();
        },
        quiet() ? 0 : SETTLE,
      );
    };
    camera.toFrame(quiet() ? 0 : BOARD);
    if (quiet()) return settle();
    const { x, up } = walking.hero;
    walking.hero.facing = 1;
    play('plask', { size: 0.2 });
    flight = { time: 0, length: BOARD, from: { x, up }, to: SEATED, arc: 120, then: settle };
  };

  const talk = async (kind = sea().met ? 'greet' : 'tellStory', line) => {
    if (kind !== 'remark') greeted = true;
    if (kind === 'tellStory') meetCaptain();
    const hero = walking.hero;
    if (hero.x > 1400) walking.go(1385);
    const cameHome = home;
    if (kind !== 'remark') home = false;
    const answer = await (kind === 'remark'
      ? captain.remark(line)
      : captain[kind]({ home: cameHome }));
    if (answer === 'los') castOff(false);
    else if (answer === 'fragt') {
      loadFreight(dayKey());
      castOff(true);
    }
  };

  const open = id => {
    if (casting) return;
    const hero = walking.hero;
    if (id === 'by') {
      play('papir');
      onLeave?.();
    } else if (id === 'tavle') {
      play('papir');
      onOpen?.('tavle');
    } else if (id === 'baadhus') {
      if (isDone('fyr')) {
        play('papir');
        onOpen?.('butik');
      } else talk('remark', QUAY.shut);
    } else if (id === 'kaptajn') {
      hero.facing = 1;
      talk();
    } else if (id === 'jolle') castOff(false);
  };

  const choose = stop => {
    if (casting) return;
    if (captain.talking) {
      if (stop.id === 'kaptajn') return;
      captain.drop();
      actors.pose('kaptajn');
    }
    if (quiet()) walking.put(stop.at);
    if (Math.abs(walking.hero.x - stop.at) < 8) return open(stop.id);
    walking.go(stop.at, stop.id);
  };

  const stops = createStops(world, view, {
    layer: scene.layers.bag,
    onChoose: choose,
    onFocus: stop => (focused = stop),
  });
  const sky = createSkyButton(stops.nav, view);
  const call = createCall(scene.layers.folk, view, {
    onShout: () => play('tale', { who: 'kaptajn' }),
    onFetch: () => !quiet() && choose(STOPS.find(stop => stop.id === 'kaptajn')),
  });
  for (const [id, button] of stops.buttons) {
    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') hovered = id;
    });
    button.addEventListener('pointerleave', () => (hovered = null));
  }

  const interrupt = () => {
    if (captain.talking && !captain.telling) captain.hush();
    return !captain.talking;
  };

  const input = createInput(root, view, {
    onHold: x => {
      if (casting) return;
      lastPoint = x;
      if (interrupt()) walking.go(x);
    },
    onTap: (x, y) => {
      if (casting || captain.talking) return;
      const hero = walking.hero;
      if (Math.abs(x - hero.x) < 62 && y > 560 - hero.up && y < 730 - hero.up) walking.jump();
      else walking.go(x);
    },
    onRelease: () => walking.stop(),
    onJump: () => !casting && walking.jump(),
    onUse: () => {
      const stop = nearStop(walking.hero.x);
      if (stop && !casting) open(stop.id);
    },
    onKey: key => {
      if (casting) return;
      if (key === 'k') onOpen?.('kort');
      if (key === 'b') onOpen?.('bog');
    },
  });

  const advance = dt => {
    const hero = walking.hero;
    if (flight) {
      flight.time = Math.min(flight.length, flight.time + dt);
      const t = flight.time / flight.length,
        { from, to, arc } = flight;
      hero.x = from.x + (to.x - from.x) * t;
      hero.up = from.up + (to.up - from.up) * t + Math.sin(Math.PI * t) * arc;
      hero.moving = false;
      if (t === 1) {
        const then = flight.then;
        flight = null;
        then?.();
      }
      return;
    }
    if (casting) return;
    const holding = input.holdingAt;
    if (holding !== null && !captain.talking) {
      if (Math.abs(holding - lastPoint) > 2) lastPoint = holding;
      walking.go(holding);
    }
    const push = input.push;
    if (push && !interrupt()) walking.update(dt, 0);
    else walking.update(dt, push);
  };

  const near = () => {
    if (casting || flight) return;
    const stop = nearStop(walking.hero.x),
      closed = stop?.id === 'baadhus' && !sea().met,
      shown =
        focused ??
        STOPS.find(entry => entry.id === hovered) ??
        (captain.talking || closed ? null : stop);
    stops.light(shown);
    actors.captain.classList.toggle('naer', shown?.id === 'kaptajn');
    for (const id of ['tavle', 'baadhus'])
      scene.nodesOf(id).forEach(node => node.classList.toggle('naer', shown?.id === id));
    root.classList.toggle('naer-jolle', shown?.id === 'jolle');
    if (greeted || captain.talking || stop?.id !== 'kaptajn') return;
    const busy = walking.waiting && walking.waiting !== 'kaptajn';
    if (!sea().met) {
      walking.stop();
      input.release();
      talk('tellStory');
    } else if (!busy && !walking.hero.moving) talk('greet');
  };

  const tick = now => {
    if (!active) return;
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    clock += dt;
    advance(dt);
    near();
    const alone = !sea().met && !captain.talking && !casting && !flight && !cardOpen();
    call.update(dt, alone && !walking.hero.moving);
    if (!casting) {
      gull.update(dt, walking.hero.x, quiet());
      if (alone)
        actors.pose(!quiet() && Math.floor(clock / WAVE) % 3 ? 'kaptajn-peger' : 'kaptajn');
    }
    camera.update(dt, {
      hero: walking.hero,
      talking: captain.talking,
      focus: focused,
      locked: casting,
      quiet: quiet(),
    });
    actors.paint(walking.hero);
  };

  const measure = () => {
    view.measure();
    if (casting) camera.cut();
    actors.paint(walking.hero);
    gull.paint();
  };
  const watch = new ResizeObserver(() => active && measure());

  const changed = () => active && refresh();
  const hatChanged = () => actors.setHat(wornHat());

  return {
    enter({ from = 'by', silent = false } = {}) {
      if (active) return;
      active = true;
      casting = false;
      greeted = silent;
      call.reset();
      home = from === 'hav';
      focused = null;
      flight = null;
      root.hidden = false;
      root.classList.remove('stille', 'sejler');
      root.classList.toggle('ro', quiet());
      actors.aboard(false);
      actors.pose('kaptajn');
      gull.show(true);
      const landing = from === 'hav' ? 1430 : 1180;
      walking.put(landing);
      walking.hero.facing = from === 'hav' ? -1 : 1;
      refresh();
      view.measure();
      camera.jump(walking.hero);
      if (!quiet()) {
        const start = from === 'hav' ? SEATED : { x: 940, up: 430 };
        flight = {
          time: 0,
          length: HOP,
          from: start,
          to: { x: landing, up: 0 },
          arc: from === 'hav' ? 130 : 90,
          then: () => play('plask', { size: 0.1 }),
        };
        Object.assign(walking.hero, start);
      }
      actors.paint(walking.hero);
      input.listen();
      watch.observe(root);
      document.addEventListener('hav:skift', changed);
      document.addEventListener('ost:skift', changed);
      document.addEventListener('hat:skift', hatChanged);
      last = performance.now();
      frame = requestAnimationFrame(tick);
    },

    leave() {
      active = false;
      cancelAnimationFrame(frame);
      captain.drop();
      input.silence();
      watch.disconnect();
      document.removeEventListener('hav:skift', changed);
      document.removeEventListener('ost:skift', changed);
      document.removeEventListener('hat:skift', hatChanged);
      root.hidden = true;
    },

    setNight(on) {
      dark = Boolean(on);
      root.classList.toggle('nat', dark);
      if (active) refresh();
    },

    sail: () => choose(STOPS.find(stop => stop.id === 'jolle')),

    setHat(id) {
      actors.setHat(id);
    },

    refresh() {
      if (active) refresh();
    },
  };
}
