import * as THREE from '../../assets/three/three.module.min.js';
import { FACTS } from '../game/facts.js';
import { sea } from '../game/state.js';
import { ease } from './easing.js';
import { angleTo } from './motion.js';

const RADIUS = 0.115;
const PULL = 0.2;
const HOLD = 1.05;
const ASIDE = 1.3;

export const createGlasses = ({ ocean, steering, hud, sound, animals, onLogged }) => {
  const { view, camera } = ocean;
  const spot = new THREE.Vector3();
  const eye = { x: 0, y: 0, z: 0 };
  let on = false;
  let held = 0;
  let target = null;
  let extra = null;
  let opened = 0;
  let hands = 0;

  const known = id => sea().animals.includes(id);
  const waysTo = one => {
    const dx = one.x - eye.x;
    const dy = one.y + (one.lift ?? 0.4) - eye.y;
    const dz = one.z - eye.z;
    const far = Math.hypot(dx, dz);
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, far), far };
  };
  const inSight = one => one.shown !== false && one.away < (one.range ?? 120);
  const candidates = () => (extra ? extra() : animals()).filter(inSight);

  const look = () => {
    eye.x = ocean.at.x;
    eye.y = 2.5;
    eye.z = ocean.at.z;
  };

  const best = () => {
    let found = null;
    for (const one of candidates()) {
      const ways = waysTo(one);
      const aside = angleTo(view.glass.yaw, ways.yaw);
      const rise = ways.pitch - view.glass.pitch;
      const off = Math.hypot(aside, rise);
      if (off < PULL && (!found || off < found.off)) found = { one, turn: aside, rise, off };
    }
    return found;
  };

  const beside = () => {
    let found = null;
    for (const one of candidates()) {
      const ways = waysTo(one);
      const aside = angleTo(view.glass.yaw, ways.yaw);
      if (Math.abs(aside) < ASIDE && (!found || Math.abs(aside) < Math.abs(found.turn)))
        found = { turn: aside, rise: ways.pitch - view.glass.pitch };
    }
    return found;
  };

  const open = () => {
    look();
    on = true;
    held = opened = hands = 0;
    target = null;
    const first = candidates()
      .map(one => ({ one, ...waysTo(one) }))
      .map(item => ({ ...item, turn: angleTo(view.heading, item.yaw) }))
      .filter(item => Math.abs(item.turn) < 1.25)
      .sort(
        (a, b) =>
          Number(known(a.one.id)) - Number(known(b.one.id)) || Math.abs(a.turn) - Math.abs(b.turn),
      )[0];
    view.lookThrough(true, first ? first.yaw : view.heading);
    if (first) view.glass.pitch = first.pitch;
    steering.setLooking(true);
    hud.setGlasses(true);
    sound.play('papir');
  };

  const close = () => {
    on = false;
    target = null;
    view.lookThrough(false);
    steering.setLooking(false);
    hud.setGlasses(false);
  };

  const steer = (dt, input) => {
    const drag = steering.takeDrag();
    const span = (camera.fov * Math.PI) / 180 / ocean.stage.size().height;
    view.aimGlass(
      drag.x * span * 1.15 - input.lookX * dt * 0.5,
      drag.y * span * 1.15 + input.lookY * dt * 0.35,
    );
    hands = drag.x || drag.y || input.lookX || input.lookY ? 1.4 : hands - dt;
  };

  const search = dt => {
    const next = extra && hands <= 0 && beside();
    if (next) {
      const share = ease(dt, 0.55);
      view.aimGlass(next.turn * share, next.rise * share);
    }
    target = null;
    held = Math.max(0, held - dt * 2);
    hud.setRing(held / HOLD, '');
  };

  const keepOn = (dt, seen) => {
    const pull = ease(dt, 0.22);
    view.aimGlass(seen.turn * pull, seen.rise * pull);
    if (seen.one !== target) {
      target = seen.one;
      held = 0;
    }
    const steady = seen.off < RADIUS * 0.6 && opened > 0.35;
    const { id } = seen.one;
    const name = FACTS[id]?.name ?? '';
    if (known(id) && !extra) {
      hud.setRing(0, name);
      return;
    }
    held = steady ? held + dt : Math.max(0, held - dt);
    hud.setRing(Math.min(1, held / HOLD), known(id) ? name : '?');
    if (held < HOLD) return;
    held = 0;
    target = null;
    onLogged(seen.one);
  };

  return {
    get on() {
      return on;
    },
    open,
    close,
    toggle: () => (on ? close() : open()),
    only(list) {
      extra = list;
    },
    nearby() {
      let found = null;
      for (const one of candidates()) {
        if (known(one.id) || one.away > Math.min(75, one.range)) continue;
        if (!found || one.away < found.away) found = one;
      }
      return found;
    },
    screenOf(one) {
      spot.set(one.x, one.y + (one.lift ?? 0.4) + 1.1, one.z).project(camera);
      return spot.z < 1 && Math.abs(spot.x) < 0.96 && Math.abs(spot.y) < 0.9
        ? { x: spot.x * 0.5 + 0.5, y: 0.5 - spot.y * 0.5 }
        : null;
    },
    update(dt, input) {
      if (!on) return;
      look();
      opened += dt;
      steer(dt, input);
      const seen = best();
      if (seen) keepOn(dt, seen);
      else search(dt);
    },
  };
};
