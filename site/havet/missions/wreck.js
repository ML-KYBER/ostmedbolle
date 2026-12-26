import * as THREE from '../../assets/three/three.module.min.js';
import { clamp } from '../../assets/js/core/numbers.js';
import { TASK, WRECK } from '../game/lines.js';
import { distance } from '../game/places.js';
import { buildAfloat } from '../models/afloat/index.js';
import { FINDS } from './finds.js';

const OVER = 7;
const DEEP = 9;
const HEAVY = [0.3, 0.25, 0.2];

export default (voyage, desk) => {
  const { ocean, radio, sound, hud, gull, places } = voyage;
  const { at } = ocean;
  const wreck = places.get('vrag');
  const easy = desk.easy();
  const first = Math.random() * Math.PI * 2;
  const spots = [0, 1, 2].map(i => {
    for (let tries = 0; tries < 24; tries++) {
      const turn = first + i * 2.25 + tries * 0.26;
      const away = 27 + ((i * 7 + tries * 3) % 13);
      const spot = { x: wreck.x + Math.cos(turn) * away, z: wreck.z + Math.sin(turn) * away };
      if (ocean.shore.at(spot.x, spot.z) > 8) return spot;
    }
    return { x: wreck.x + 34, z: wreck.z };
  });
  const hook = buildAfloat('krog');
  const rope = new THREE.Group();
  let found = 0;
  let misses = 0;
  let cry = 0;
  let word = null;
  let holding = false;
  let caught = false;
  let pulled = 0;
  let strain = 0;
  let creak = 0;
  let bubbles = 0;
  let load = null;
  let shown = 0;

  rope.add(hook.group);
  rope.visible = false;
  ocean.scene.add(rope);
  desk.task(TASK.vrag(0));
  radio.tell([WRECK.start, WRECK.how]);

  const spot = () => spots[found];
  const away = () => distance(spot(), at);

  const land = () => {
    const line = WRECK.finds[found];
    found += 1;
    caught = holding = false;
    pulled = strain = 0;
    bubbles = 0;
    shown = 3.4;
    hud.setPull(0, 0);
    sound.play(found === spots.length ? 'chest' : 'place');
    ocean.rings.add(rope.position.x, rope.position.z, { size: 4 });
    radio.say(line, { urgent: true });
    voyage.crew.cheer(1.2);
    desk.progress();
    desk.task(TASK.vrag(found));
  };

  const slip = () => {
    misses += 1;
    strain = 0.2;
    pulled = Math.max(0, pulled - 0.4);
    holding = false;
    sound.play('splash', { size: 0.4 });
    radio.say(WRECK.slipped[(misses - 1) % WRECK.slipped.length], { urgent: true });
    desk.fail();
  };

  const putAway = dt => {
    shown -= dt;
    if (shown > 0) return false;
    rope.visible = false;
    if (found < spots.length) return false;
    desk.win({ perfect: misses === 0 });
    return true;
  };

  const haul = dt => {
    const target = spot();
    at.speed *= Math.exp(-dt * 5);
    at.x += (target.x - at.x) * Math.min(1, dt * 1.4);
    at.z += (target.z - at.z) * Math.min(1, dt * 1.4);
    strain = Math.max(0, strain + (holding ? 0.44 - easy * 0.08 : -0.95) * dt);
    if (holding) pulled = Math.min(1, pulled + HEAVY[found] * dt);
    creak -= dt;
    if (holding && creak <= 0) {
      creak = 0.5 - strain * 0.2;
      sound.play('haul');
    }
    hud.setPull(pulled, clamp(strain, 0, 1));
    if (strain >= 1) slip();
    if (pulled >= 1) land();
  };

  const hangRope = time => {
    const side = at.heading;
    const x = at.x - Math.cos(side) * 1.75;
    const z = at.z + Math.sin(side) * 1.75;
    const depth = shown > 0 ? -1.35 : DEEP * (1 - pulled) - 0.2;
    rope.position.set(x, ocean.height(x, z) - depth, z);
    rope.rotation.y = side + Math.sin(time * 1.2) * 0.3;
    hook.parts.line.scale.y = Math.max(0.6, 2.6 + depth);
    if (load) load.position.set(0.1, -1.05, 0);
  };

  const wordFor = (far, heat) => {
    if (far < OVER) return WRECK.hot;
    return heat > 0.55 ? WRECK.warm : WRECK.cold;
  };

  const call = (dt, far) => {
    cry -= dt;
    if (cry <= 0) {
      const heat = clamp(1 - (far - OVER) / 46, 0, 1);
      cry = 2.7 - heat * 2.15;
      sound.play('gull-cry', { heat });
      word = wordFor(far, heat);
    }
    if (far < OVER + 2) gull.circle({ ...spot(), radius: 3, height: 4.2 });
    else if (gull.mode !== 'follow') gull.follow();
  };

  const bubble = dt => {
    bubbles -= dt;
    if (Math.random() >= dt * 2.4) return;
    const { x, z } = spot();
    ocean.rings.add(x + (Math.random() - 0.5) * 3, z + (Math.random() - 0.5) * 3, {
      size: 1.1 + Math.random() * 1.3,
      life: 1.2,
    });
  };

  return {
    spotNow: () => spot() ?? null,
    help: {
      picture: () => (bubbles = 26),
      line() {
        bubbles = 40;
        radio.say(WRECK.how);
      },
    },
    prompt() {
      if (found >= spots.length || (!caught && away() > OVER)) return null;
      return {
        choices: [{ id: 'hal', label: strain > 0.72 ? WRECK.tight : WRECK.haul, hold: true }],
        action: () => {},
      };
    },
    marks() {
      if (!word || caught) return [];
      return [{ x: gull.at.x, y: gull.at.y + 1.1, z: gull.at.z, text: word, kind: 'maage' }];
    },
    press(down) {
      if (found >= spots.length) return false;
      if (!down) {
        const was = holding;
        holding = false;
        return was || caught;
      }
      if (!caught && away() > OVER) return false;
      if (!caught) {
        caught = true;
        if (load) rope.remove(load);
        load = FINDS[found]();
        rope.add(load);
        rope.visible = true;
        shown = 0;
        sound.play('rope');
        sound.play('splash', { size: 0.3 });
      }
      holding = true;
      return true;
    },
    update(dt, time) {
      hook.update(time, dt);
      if (shown > 0 && putAway(dt)) return;
      if (caught) haul(dt);
      if (rope.visible) hangRope(time);
      if (found >= spots.length || caught) return;
      const far = away();
      call(dt, far);
      if (far < 16) desk.progress();
      if (bubbles > 0 || easy > 1) bubble(dt);
    },
    stop() {
      ocean.scene.remove(rope);
      gull.follow();
    },
  };
};
