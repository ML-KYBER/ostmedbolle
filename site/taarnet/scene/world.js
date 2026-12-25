import * as THREE from '../../assets/three/three.module.min.js';
import { createBunPool } from '../buns/bun-pool.js';
import { createWind } from '../top-wind.js';
import { walkerStandIn } from '../walker/walker-stand-in.js';
import { createBackdrop } from './backdrop.js';
import { createRig } from './camera.js';
import { createChunks } from './chunks.js';
import { NICHES_PER_TURN } from './layout.js';
import { buildLife } from './life.js';
import { WALK_RADIUS } from './measures.js';
import { createBuilder, paint } from './mesh-builder.js';
import { buildNiches, focusGeometries } from './niches.js';
import { buildProps } from './props.js';
import { buildSection } from './section.js';
import { buildShell } from './shell.js';
import { addLights, flatMaterial, inkMaterial, toonMaterial } from './toon-kit.js';
import { buildTrophy } from './trophy.js';

const CUT_AT = 0.02;
const NO_CUT = 1e6;
const GLOW_OPACITY = 0.2;
const RIDE_TURNS = 1;

const createMaterials = cut => ({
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
});

const buildTower = (layout, nicheCount, materials) => {
  const chunks = createChunks();
  const hull = createBuilder();
  const { core, windows } = buildShell(layout, chunks);
  buildNiches(layout, chunks, nicheCount - 1);
  buildProps(layout, chunks, hull);
  buildTrophy(layout, chunks, hull);
  buildLife(layout, chunks, windows);
  return { core, hull, walls: chunks.build(materials) };
};

const createPainted = towerGroup => {
  const geometries = [];
  return {
    addMesh: (geometry, material, parent = towerGroup) => {
      const mesh = new THREE.Mesh(geometry, material);
      geometries.push(geometry);
      parent.add(mesh);
      return mesh;
    },
    paintAll: dark => geometries.forEach(geometry => paint(geometry, dark)),
  };
};

const turnOf = mesh => ({
  mesh,
  turn: Number(mesh.name.split('-')[1]),
  glow: mesh.name.startsWith('glow'),
});

export const createWorld = (tower, layout, onArtLoaded) => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(16, 1, 1, 400);
  const rig = createRig(camera);
  const lights = addLights(scene);
  const cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), CUT_AT);
  const towerGroup = new THREE.Group();
  const sectionGroup = new THREE.Group();
  const walkerAnchor = new THREE.Group();
  const materials = createMaterials(cut);
  const { addMesh, paintAll } = createPainted(towerGroup);
  scene.add(camera, towerGroup, sectionGroup, walkerAnchor);

  const { core, hull, walls } = buildTower(layout, tower.niches.length, materials);
  const wind = createWind(walls.group, layout);
  const focusShapes = focusGeometries();
  const focus = new THREE.Group();
  const focusHalo = addMesh(focusShapes.halo, materials.glow, focus);
  const stand = walkerStandIn();
  const shadow = addMesh(stand.shadow, materials.flat, scene);
  const buns = createBunPool(towerGroup);
  const backdrop = createBackdrop(camera, onArtLoaded);
  const turns = walls.group.children.map(turnOf);
  towerGroup.add(walls.group, focus);
  addMesh(core.hull, materials.ink);
  addMesh(core.lit, materials.lit);
  addMesh(hull.build(), materials.ink);
  addMesh(buildSection(layout), materials.flat, sectionGroup);
  addMesh(focusShapes.lit, materials.flat, focus);
  addMesh(stand.figure, materials.flat, walkerAnchor).name = 'pladsholder';
  focusHalo.renderOrder = 3;
  focus.visible = false;
  walkerAnchor.position.set(0, 0, WALK_RADIUS);
  shadow.position.set(0.16, 0.012, WALK_RADIUS + 0.12);

  const cull = (progress, dark) => {
    const here = Math.floor(progress / NICHES_PER_TURN);
    for (const { mesh, turn, glow } of turns)
      mesh.visible = (!rig.inside || Math.abs(turn - here) <= RIDE_TURNS) && (!glow || dark);
  };

  const setNight = dark => {
    paintAll(dark);
    lights.setNight(dark);
    buns.setNight(dark);
    backdrop.setNight(dark);
    focusHalo.visible = dark;
  };

  const setInside = inside => {
    rig.setInside(inside);
    sectionGroup.visible = !inside;
    cut.constant = inside ? NO_CUT : CUT_AT;
    shadow.visible = !inside;
  };

  return {
    scene,
    camera,
    rig,
    materials,
    towerGroup,
    sectionGroup,
    walkerAnchor,
    walls,
    wind,
    focus,
    shadow,
    buns,
    backdrop,
    cull,
    setNight,
    setInside,
  };
};
