import * as THREE from '../assets/three/three.module.min.js';
import { createBunPool } from './bun-pool.js';
import { guestPlinth, guestSlot } from './guest-plinth.js';
import { createBuilder, paint } from './mesh-builder.js';
import { createPlaces } from './niche-places.js';
import { linearOf, SKY, TONES } from './tones.js';
import { addLights, flatMaterial, inkMaterial, setInkViewport, toonMaterial } from './toon-kit.js';
import { createBackdrop } from './tower-backdrop.js';
import { INSIDE, createRig } from './tower-camera.js';
import { createChunks } from './tower-chunks.js';
import { NICHES_PER_TURN } from './tower-layout.js';
import { CORE_RADIUS, TOP_BUN_SCALE, WALK_RADIUS, polar } from './tower-measures.js';
import { buildNiches, focusGeometries, nicheFrame } from './tower-niches.js';
import { buildLife } from './tower-life.js';
import { buildProps } from './tower-props.js';
import { buildSection } from './tower-section.js';
import { buildShell } from './tower-shell.js';
import { createWind } from './top-wind.js';
import { buildTrophy } from './tower-trophy.js';
import { walkerStandIn } from './walker-stand-in.js';

const SLOT_ANGLE = (Math.PI * 2) / NICHES_PER_TURN;
const PHONE_WIDTH = 500;
const POP = 0.38;
const CUT_AT = 0.02;
const GLOW_OPACITY = 0.2;
const NO_CUT = 1e6;
const RIDE_TURNS = 1;
const ZOOM_RATE = 6.5;
const WIND_FRAME_MS = 32;

export const createTowerScene = (canvas, tower, layout, { night = false, still = false } = {}) => {
  const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: innerWidth >= PHONE_WIDTH,
      powerPreference: 'high-performance',
    }),
    scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(16, 1, 1, 400),
    rig = createRig(camera),
    lights = addLights(scene),
    cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), CUT_AT),
    towerGroup = new THREE.Group(),
    sectionGroup = new THREE.Group(),
    walkerAnchor = new THREE.Group(),
    chunks = createChunks(),
    hullBuilder = createBuilder(),
    materials = {
      lit: toonMaterial({ vertexColors: true }),
      wall: toonMaterial({ vertexColors: true, clippingPlanes: [cut] }),
      flat: flatMaterial(),
      glow: new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: GLOW_OPACITY,
        depthWrite: false,
      }),
      ink: inkMaterial(),
    },
    count = tower.niches.length,
    painted = [],
    pops = new Map(),
    flags = new Set();
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  scene.add(camera, towerGroup, sectionGroup, walkerAnchor);

  const shell = buildShell(layout, chunks);
  buildNiches(layout, chunks, count - 1);
  buildProps(layout, chunks, hullBuilder);
  buildTrophy(layout, chunks, hullBuilder);
  buildLife(layout, chunks, shell.windows);
  const built = chunks.build(materials),
    keep = (geometry, material, parent = towerGroup) => {
      const mesh = new THREE.Mesh(geometry, material);
      painted.push(geometry);
      parent.add(mesh);
      return mesh;
    },
    wind = createWind(built.group, layout),
    focusShapes = focusGeometries(),
    focusGroup = new THREE.Group(),
    focusHalo = keep(focusShapes.halo, materials.glow, focusGroup),
    stand = walkerStandIn(),
    shadow = keep(stand.shadow, materials.flat, scene),
    pool = createBunPool(towerGroup),
    backdrop = createBackdrop(camera, () => wake());
  const turned = built.group.children.map(mesh => ({
    mesh,
    turn: Number(mesh.name.split('-')[1]),
    glow: mesh.name.startsWith('glow'),
  }));
  const cull = () => {
    const here = Math.floor(progress / NICHES_PER_TURN);
    for (const { mesh, turn, glow } of turned)
      mesh.visible = (!rig.inside || Math.abs(turn - here) <= RIDE_TURNS) && (!glow || dark);
  };
  towerGroup.add(built.group, focusGroup);
  keep(shell.core.hull, materials.ink);
  keep(shell.core.lit, materials.lit);
  keep(hullBuilder.build(), materials.ink);
  keep(buildSection(layout), materials.flat, sectionGroup);
  keep(focusShapes.lit, materials.flat, focusGroup);
  keep(stand.figure, materials.flat, walkerAnchor).name = 'pladsholder';
  focusHalo.renderOrder = 3;
  focusGroup.visible = false;
  walkerAnchor.position.set(0, 0, WALK_RADIUS);
  shadow.position.set(0.16, 0.012, WALK_RADIUS + 0.12);

  let progress = 0,
    dark = false,
    focused = -1,
    lost = false,
    frameId = 0,
    lastTime = 0,
    lastWind = 0,
    poolKey = '',
    zoom = 0,
    zoomGoal = 0,
    onZoomed = null,
    guest = null;

  const here = () => layout.at(progress);
  const places = createPlaces(tower, layout, rig, camera, () => progress);
  const { isTop, frameOf, liveIndices } = places;

  const best = { ...tower.niches[count - 1]?.sculpture, best: true };

  const refill = force => {
    const live = liveIndices(),
      key = `${live[0]}-${live.length}-${rig.inside}`;
    if (!force && key === poolKey && !pops.size) return;
    poolKey = key;
    pool.fill(
      live.map(index => ({
        frame: frameOf(index, new THREE.Matrix4()),
        sculpture: isTop(index) ? best : tower.niches[index].sculpture,
        grow: (isTop(index) ? TOP_BUN_SCALE : 1) * (1 + POP * (pops.get(index) ?? 0)),
        flagged: flags.has(index),
        backed: !isTop(index),
      })),
    );
  };

  const place = () => {
    const { angle, y } = here(),
      slope = Math.atan2(
        layout.at(progress + 0.3).y - layout.at(progress - 0.3).y,
        0.6 * SLOT_ANGLE * WALK_RADIUS,
      );
    towerGroup.rotation.y = -angle;
    towerGroup.position.y = -y;
    sectionGroup.position.y = -y;
    shadow.rotation.z = slope;
    backdrop.update(angle, y);
    cull();
    rig.setRise(
      layout.at(progress + INSIDE.behind).y - y,
      layout.at(Math.max(0, progress + INSIDE.ahead)).y - y,
    );
    if (rig.inside)
      walkerAnchor.lookAt(camera.position.x, walkerAnchor.position.y, camera.position.z);
    else walkerAnchor.rotation.set(0, 0, 0);
    refill(false);
  };

  const animate = dt => {
    let moving = false;
    const ease = still ? 1 : 1 - Math.exp(-dt * 16);
    if (zoom !== zoomGoal) {
      const next = zoom + (zoomGoal - zoom) * (still ? 1 : 1 - Math.exp(-dt * ZOOM_RATE));
      zoom = Math.abs(zoomGoal - next) < 0.004 ? zoomGoal : next;
      rig.setZoom(zoom);
      place();
      if (zoom === zoomGoal) onZoomed?.(zoom);
      else moving = true;
    }
    for (const [index, value] of pops) {
      const goal = index === focused ? 1 : 0,
        next = value + (goal - value) * ease;
      if (Math.abs(goal - next) < 0.01) {
        if (goal) pops.set(index, 1);
        else pops.delete(index);
      } else {
        pops.set(index, next);
        moving = true;
      }
    }
    return moving;
  };

  const frame = now => {
    frameId = 0;
    const dt = Math.min(0.05, (now - lastTime) / 1000) || 0.016;
    lastTime = now;
    const popping = pops.size > 0,
      moving = animate(dt),
      windy = !still && !rig.inside && wind.active(progress);
    if (windy && !moving && now - lastWind < WIND_FRAME_MS) {
      frameId = requestAnimationFrame(frame);
      return;
    }
    if (windy) {
      lastWind = now;
      wind.set(now / 1000);
    }
    if (popping) refill(true);
    renderer.render(scene, camera);
    if (moving || windy) frameId = requestAnimationFrame(frame);
  };

  function wake() {
    if (frameId || lost) return;
    lastTime = performance.now();
    frameId = requestAnimationFrame(frame);
  }

  const setNight = on => {
    dark = Boolean(on);
    built.setNight(dark);
    cull();
    painted.forEach(geometry => paint(geometry, dark));
    lights.setNight(dark);
    pool.setNight(dark);
    guest?.setNight(dark);
    backdrop.setNight(dark);
    focusHalo.visible = dark;
    renderer.setClearColor(new THREE.Color(...linearOf(dark ? SKY.night[2] : SKY.day[2])));
    wake();
  };

  const resize = () => {
    const width = canvas.clientWidth || innerWidth,
      height = canvas.clientHeight || innerHeight;
    renderer.setSize(width, height, false);
    setInkViewport(width, height);
    rig.resize(width, height);
    backdrop.frame(camera.fov, width / height, rig.far.view, rig.far.feet);
    place();
    wake();
  };

  const setGuest = (sculpture, total) => {
    if (guest) {
      towerGroup.remove(guest.group);
      guest.dispose();
      guest = null;
    }
    if (!sculpture) return -1;
    const slot = guestSlot(tower, layout, total);
    guest = guestPlinth(sculpture, layout, slot, materials);
    guest.setNight(dark);
    towerGroup.add(guest.group);
    wake();
    return slot;
  };

  const capture = (width, height, slot) => {
    const keepProgress = progress,
      keepZoom = zoom,
      ratio = renderer.getPixelRatio(),
      out = document.createElement('canvas');
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    setInkViewport(width, height);
    rig.setZoom(0);
    rig.resize(width, height);
    backdrop.frame(camera.fov, width / height, rig.far.view, rig.far.feet);
    walkerAnchor.visible = false;
    progress = slot;
    place();
    renderer.render(scene, camera);
    out.width = width;
    out.height = height;
    out.getContext('2d').drawImage(canvas, 0, 0);
    walkerAnchor.visible = true;
    renderer.setPixelRatio(ratio);
    progress = keepProgress;
    rig.setZoom(keepZoom);
    resize();
    renderer.render(scene, camera);
    return out;
  };

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(frameId);
    frameId = 0;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    wake();
  });

  setNight(night);
  resize();

  return {
    renderer,
    scene,
    camera,
    walkerAnchor,
    get progress() {
      return progress;
    },
    get night() {
      return dark;
    },
    get inside() {
      return rig.inside;
    },
    setProgress: slot => {
      progress = Math.min(layout.topSlot, Math.max(0, slot));
      place();
      wake();
    },
    setNight,
    setInside: on => {
      rig.setInside(Boolean(on));
      sectionGroup.visible = !rig.inside;
      cut.constant = rig.inside ? NO_CUT : CUT_AT;
      shadow.visible = !rig.inside;
      backdrop.frame(camera.fov, camera.aspect, rig.far.view, rig.far.feet);
      poolKey = '';
      place();
      wake();
    },
    tower: towerGroup,
    top: layout.topSlot,
    capture,
    get zoom() {
      return zoom;
    },
    setCloseUp: (on, { instant = false, done = null } = {}) => {
      zoomGoal = on ? 1 : 0;
      onZoomed = done;
      if (instant || still || zoom === zoomGoal) {
        zoom = zoomGoal;
        rig.setZoom(zoom);
        place();
        done?.(zoom);
      }
      wake();
    },
    setDrift: (across, up) => {
      rig.setDrift(across, up);
      wake();
    },
    screenOf: places.screenOf,
    nicheNear: places.nicheNear,
    focus: index => {
      focused = index >= 0 && index < count ? index : -1;
      if (focused >= 0 && !pops.has(focused)) pops.set(focused, still ? 1 : 0);
      focusGroup.visible = focused >= 0 && !isTop(focused);
      if (focusGroup.visible) {
        const { angle, y } = nicheFrame(layout, focused);
        focusGroup.position.fromArray(polar(CORE_RADIUS, angle, y));
        focusGroup.rotation.y = angle;
      }
      refill(true);
      wake();
    },
    flag: (index, on) => {
      if (on) flags.add(index);
      else flags.delete(index);
      refill(true);
      wake();
    },
    guest: setGuest,
    resize,
    wake,
    dispose: () => {
      cancelAnimationFrame(frameId);
      lost = true;
      setGuest(null);
      pool.dispose();
      backdrop.dispose();
      built.dispose();
      wind.dispose();
      painted.forEach(geometry => geometry.dispose());
      Object.values(materials).forEach(material => material.dispose());
      renderer.dispose();
    },
  };
};
