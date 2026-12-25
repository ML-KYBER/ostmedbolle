import * as THREE from '../../assets/three/three.module.min.js';
import { createPlaces } from '../niches/niche-places.js';
import { INSIDE } from './camera.js';
import { createGuest } from './guest-plinth.js';
import { SLOT_ANGLE } from './layout.js';
import { createLiveBuns } from './live-buns.js';
import { createLoop } from './loop.js';
import { CORE_RADIUS, WALK_RADIUS, polar } from './measures.js';
import { nicheFrame } from './niches.js';
import { SKY, linearOf } from './tones.js';
import { setInkViewport } from './toon-kit.js';
import { createWorld } from './world.js';
import { createZoom } from './zoom.js';

const PHONE_WIDTH = 500;
const WIND_FRAME_MS = 32;

const createRenderer = canvas => {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: innerWidth >= PHONE_WIDTH,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  return renderer;
};

const slopeAt = (layout, slot) =>
  Math.atan2(layout.at(slot + 0.3).y - layout.at(slot - 0.3).y, 0.6 * SLOT_ANGLE * WALK_RADIUS);

const riseTo = (layout, slot, y) => layout.at(slot).y - y;

export const createTowerScene = (canvas, tower, layout, { night = false, still = false } = {}) => {
  const renderer = createRenderer(canvas);
  const world = createWorld(tower, layout, () => wake());
  const { scene, camera, rig, towerGroup, walkerAnchor, backdrop, wind, focus } = world;
  const state = { progress: 0, dark: false, lastWind: 0 };
  const wake = createLoop(canvas, (now, dt) => draw(now, dt));
  const places = createPlaces(tower, layout, rig, camera, () => state.progress);
  const buns = createLiveBuns({ niches: tower.niches, places, pool: world.buns, rig, still, wake });
  const guest = createGuest(tower, layout, world, wake);

  const place = () => {
    const { progress } = state;
    const { angle, y } = layout.at(progress);
    towerGroup.rotation.y = -angle;
    towerGroup.position.y = -y;
    world.sectionGroup.position.y = -y;
    world.shadow.rotation.z = slopeAt(layout, progress);
    backdrop.update(angle, y);
    world.cull(progress, state.dark);
    rig.setRise(
      riseTo(layout, progress + INSIDE.behind, y),
      riseTo(layout, Math.max(0, progress + INSIDE.ahead), y),
    );
    if (rig.inside)
      walkerAnchor.lookAt(camera.position.x, walkerAnchor.position.y, camera.position.z);
    else walkerAnchor.rotation.set(0, 0, 0);
    buns.update();
  };

  const applyZoom = value => {
    rig.setZoom(value);
    place();
  };
  const zoom = createZoom({ still, apply: applyZoom, wake });

  const draw = (now, dt) => {
    const popping = buns.pops.any();
    const zooming = zoom.step(dt);
    const moving = buns.pops.step(dt) || zooming;
    const windy = !still && !rig.inside && wind.active(state.progress);
    if (windy && !moving && now - state.lastWind < WIND_FRAME_MS) return true;
    if (windy) {
      state.lastWind = now;
      wind.set(now / 1000);
    }
    if (popping) buns.fill();
    renderer.render(scene, camera);
    return moving || windy;
  };

  const setNight = on => {
    state.dark = Boolean(on);
    world.walls.setNight(state.dark);
    world.cull(state.progress, state.dark);
    world.setNight(state.dark);
    guest.setNight(state.dark);
    const sky = state.dark ? SKY.night : SKY.day;
    renderer.setClearColor(new THREE.Color(...linearOf(sky[2])));
    wake();
  };

  const frameBackdrop = aspect => backdrop.frame(camera.fov, aspect, rig.far.view, rig.far.feet);

  const setSize = (width, height) => {
    renderer.setSize(width, height, false);
    setInkViewport(width, height);
    rig.resize(width, height);
    frameBackdrop(width / height);
  };

  const resize = () => {
    setSize(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight);
    place();
    wake();
  };

  const setProgress = slot => {
    state.progress = Math.min(layout.topSlot, Math.max(0, slot));
    place();
    wake();
  };

  const setInside = on => {
    world.setInside(Boolean(on));
    frameBackdrop(camera.aspect);
    place();
    wake();
  };

  const setFocus = index => {
    const isNiche = index >= 0 && index < tower.niches.length;
    buns.pops.focus(isNiche ? index : -1);
    focus.visible = isNiche && !places.isTop(index);
    if (focus.visible) {
      const { angle, y } = nicheFrame(layout, index);
      focus.position.fromArray(polar(CORE_RADIUS, angle, y));
      focus.rotation.y = angle;
    }
    buns.fill();
    wake();
  };

  const capture = (width, height) => {
    const kept = { progress: state.progress, ratio: renderer.getPixelRatio() };
    const picture = document.createElement('canvas');
    renderer.setPixelRatio(1);
    rig.setZoom(0);
    setSize(width, height);
    walkerAnchor.visible = false;
    state.progress = layout.topSlot;
    place();
    renderer.render(scene, camera);
    picture.width = width;
    picture.height = height;
    picture.getContext('2d').drawImage(canvas, 0, 0);
    walkerAnchor.visible = true;
    renderer.setPixelRatio(kept.ratio);
    state.progress = kept.progress;
    rig.setZoom(zoom.value);
    resize();
    renderer.render(scene, camera);
    return picture;
  };

  setNight(night);
  resize();

  return {
    renderer,
    camera,
    walkerAnchor,
    tower: towerGroup,
    get progress() {
      return state.progress;
    },
    get night() {
      return state.dark;
    },
    get inside() {
      return rig.inside;
    },
    get zoom() {
      return zoom.value;
    },
    setProgress,
    setNight,
    setInside,
    setCloseUp: zoom.setCloseUp,
    setDrift: (across, up) => {
      rig.setDrift(across, up);
      wake();
    },
    focus: setFocus,
    flag: buns.setFlag,
    guest: guest.set,
    screenOf: places.screenOf,
    nicheNear: places.nicheNear,
    capture,
    resize,
    wake,
  };
};
