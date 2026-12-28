import { PLACES } from '../game/places.js';
import { waterline, setNight as setModelNight } from '../models/kit.js';
import { buildBoat } from '../models/boats/index.js';
import { buildPlace } from '../models/places/index.js';
import { ease } from './easing.js';
import { awayFrom } from './hull.js';
import { createMotion } from './motion.js';
import { createShoreMap } from './shore-map.js';
import { createSky } from './sky.js';
import { createStage } from './stage.js';
import { createView } from './view.js';
import { createRings, createTrail, createWater } from './water.js';
import { heightAt, useShore } from './waves.js';

const SUN = { x: 0.45, y: -0.9 };
const CLEAR = { near: 150, far: 640 };
const FLAT_BOAT = 0.84;

const breathe = () =>
  new Promise(resolve => {
    if ('requestIdleCallback' in window) requestIdleCallback(resolve, { timeout: 120 });
    else setTimeout(resolve, 16);
  });

const raisePlaces = async (scene, places, step) => {
  for (const spot of PLACES) {
    await breathe();
    const model = buildPlace(spot.id);
    const cos = Math.cos(spot.turn);
    const sin = Math.sin(spot.turn);
    const out = ({ x, z }) => ({ x: spot.x + x * cos + z * sin, z: spot.z - x * sin + z * cos });
    const into = ({ x, z }) => ({
      x: (x - spot.x) * cos - (z - spot.z) * sin,
      z: (x - spot.x) * sin + (z - spot.z) * cos,
    });
    model.group.position.set(spot.x, 0, spot.z);
    model.group.rotation.y = spot.turn;
    scene.add(model.group);
    places.set(spot.id, {
      ...spot,
      model,
      parts: model.parts ?? {},
      live: {},
      out,
      into,
      jetty: model.jetty ?? null,
      dock: { ...out(model.dock), heading: spot.turn - Math.PI / 2 },
      shore: model.shore ?? spot.shore,
      shape: model.shape ?? (angle => spot.shore * waterline(angle)),
    });
    step();
  }
};

const mapShores = places =>
  createShoreMap(
    [...places.values()].map(({ x, z, turn, shape, shore }) => ({
      x,
      z,
      turn,
      shape,
      reach: shore * 1.35,
    })),
  );

const PLANK_ENDS = 0.3;

/** A jetty stands in the water: its line, from the shore to its end, with room for the posts. */
const jettiesOf = places =>
  [...places.values()].flatMap(({ jetty, out }) => {
    if (!jetty) return [];
    const { x, from, to, width } = jetty;
    const a = out({ x, z: from });
    const b = out({ x, z: to - width / 2 + PLANK_ENDS });
    return [{ ax: a.x, az: a.z, bx: b.x, bz: b.z, radius: width / 2 + PLANK_ENDS, kind: 'jetty' }];
  });

/** The waves are as high as the weather has them, but half of it for a visitor who wants it calm. */
const createSwell = water => {
  const swell = { weather: 1, calm: false, lull: false };
  const wanted = () => swell.weather * (swell.calm ? 0.5 : 1) * (swell.lull ? 0.3 : 1);
  return Object.assign(swell, {
    settle: () => water.setSwell(wanted()),
    update(dt) {
      const by = wanted() - water.swell;
      if (Math.abs(by) > 0.002) water.setSwell(water.swell + by * ease(dt, 1.6));
    },
  });
};

export const createOcean = async ({ canvas, onBump, onLost, onBack, onStep }) => {
  const stage = createStage({ canvas, onLost, onBack });
  const { scene, camera } = stage;
  const places = new Map();
  let done = 0;
  const step = () => onStep?.((done += 1) / (PLACES.length + 3));
  await raisePlaces(scene, places, step);
  const shore = mapShores(places);
  useShore(shore.at);
  await breathe();

  const water = createWater({ shore, light: stage.phone });
  const swell = createSwell(water);
  const rings = createRings(water);
  const trail = createTrail(water);
  const motion = createMotion({ shore, onBump });
  const jetties = jettiesOf(places);
  motion.obstacles.push(...jetties);
  const view = createView(camera, shore);
  const boat = buildBoat();
  scene.add(water.mesh, boat.group);
  step();
  const sky = await createSky({ scene, water, sunSide: SUN });
  sky.setReach(CLEAR.near, CLEAR.far);
  step();

  let time = 0;
  let raised = 0;

  const ocean = {
    stage,
    scene,
    camera,
    places,
    shore,
    roomAt: (x, z) => Math.min(shore.at(x, z), ...jetties.map(jetty => awayFrom(jetty, x, z).away)),
    water,
    rings,
    trail,
    motion,
    view,
    sky,
    boat,
    lift: 0,
    get time() {
      return time;
    },
    at: motion.boat,
    height: (x, z) => heightAt(x, z, time, Math.hypot(x - motion.boat.x, z - motion.boat.z)),
    setNight(on) {
      setModelNight(on);
      stage.setNight(on);
      water.setNight(on);
      sky.setNight(on);
    },
    setCalm(on) {
      swell.calm = on;
      motion.setQuiet(on);
      view.setCalm(on);
    },
    setSwell(share) {
      swell.weather = share;
    },
    /** While the drawn harbour takes over, the water lies almost as still as on the quay. */
    setLull(on, { atOnce = false } = {}) {
      swell.lull = on;
      if (atOnce) swell.settle();
    },
    dress(wear, { lantern, net }) {
      boat.dress({ ...wear, lantern: lantern ? 2 : 1, net });
      motion.setHull(wear.hull);
    },
    update(dt, input, { goal = 0 } = {}) {
      time += dt;
      swell.update(dt);
      motion.update(dt, time, input);
      const at = motion.boat;
      raised += (ocean.lift - raised) * ease(dt, 0.35);
      boat.group.position.set(at.x, at.y + raised, at.z);
      boat.group.rotation.set(at.pitch, at.heading, at.roll, 'YXZ');
      boat.group.scale.setScalar(FLAT_BOAT + (1 - FLAT_BOAT) * Math.min(1, view.swing * 1.25));
      boat.update(time, dt, { speed: Math.abs(at.speed), lean: at.lean, goal, surf: at.surf });
      trail.update(dt, { x: at.x, z: at.z, heading: at.heading, pace: Math.min(1, at.pace) });
      rings.update(dt);
      water.update(time, at.x, at.z);
      sky.update(dt, at.x, at.z);
      view.update(dt, at);
      for (const place of places.values()) place.model.update?.(time, dt, place.live);
    },
  };
  water.setSwell(0.8);
  step();
  return ocean;
};
