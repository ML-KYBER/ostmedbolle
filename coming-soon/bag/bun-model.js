import * as THREE from '../assets/three/three.module.min.js';
import { createBody } from './bun-body.js';
import { createLayers } from './bun-layers.js';
import { createBoardTexture, createShadowTexture } from './bun-textures.js';
import { bunHalfHeight, bunRadius } from './bun-shape.js';

const HALF_OFFSET = 0.8;
const LID_DOME = 1.3;
const BOTTOM_DOME = 0.9;
const WHOLE_SPREAD = 0.5;
const PAINT_STEP = 0.002;

const createBoard = () => {
  const group = new THREE.Group();
  const texture = createBoardTexture();
  const top = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8 });
  const side = new THREE.MeshStandardMaterial({ color: 0x8a6238, roughness: 0.85 });
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 0.16, 72), [side, top, side]);
  slab.position.y = -0.08;
  const shadowTexture = createShadowTexture();
  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  group.add(slab, shadow);
  group.userData.dispose = () => {
    slab.geometry.dispose();
    shadow.geometry.dispose();
    for (const item of [texture, top, side, shadowTexture, shadowMaterial]) item.dispose();
  };
  return group;
};

export const createBunModel = () => {
  const root = new THREE.Group();
  const board = createBoard();
  const bun = new THREE.Group();
  const lowerGroup = new THREE.Group();
  const lidPivot = new THREE.Group();
  const layers = createLayers();
  root.add(board, bun);
  bun.add(lowerGroup, lidPivot, layers.group);
  let body = null;
  let bodyDough = null;
  let paintedAmount = -1;
  let paintedToasted = null;
  let pop = 0;

  const useBody = doughId => {
    if (bodyDough === doughId) return;
    if (body) {
      for (const mesh of [body.whole, body.lower, body.faceUp]) mesh.removeFromParent();
      body.upper.removeFromParent();
      body.faceDown.removeFromParent();
      body.dispose();
    }
    body = createBody(doughId);
    bodyDough = doughId;
    bun.add(body.whole);
    lowerGroup.add(body.lower, body.faceUp);
    lidPivot.add(body.upper, body.faceDown);
    paintedAmount = -1;
    paintedToasted = null;
  };

  return {
    root,
    bump: () => (pop = 1),
    settle: dt => {
      pop = Math.max(0, pop - dt * 5);
      bun.scale.setScalar(1 + 0.05 * pop * pop);
      return pop > 0;
    },
    update: p => {
      useBody(p.doughId);
      const height = bunHalfHeight(p.proof, p.doughId, p.amount);
      const radius = bunRadius(p.proof);
      const whole = p.cutId === 'hel';
      const toasted = p.cutId === 'ristet';
      if (Math.abs(p.amount - paintedAmount) > PAINT_STEP || toasted !== paintedToasted) {
        body.paint(p.amount);
        body.paintFace(toasted, p.amount);
        paintedAmount = p.amount;
        paintedToasted = toasted;
      }
      body.whole.visible = whole;
      lowerGroup.visible = !whole;
      lidPivot.visible = !whole;
      body.whole.scale.set(radius, height, radius);
      body.whole.position.y = height;
      const bottom = height * BOTTOM_DOME;
      body.lower.scale.set(radius, bottom, radius);
      body.lower.position.y = bottom;
      body.faceUp.scale.set(radius, radius, 1);
      body.faceUp.position.y = bottom + 0.001;
      const side = whole ? 0 : HALF_OFFSET;
      lowerGroup.position.set(-side, 0, side);
      lidPivot.position.set(side, 0, -side);
      body.upper.scale.set(radius, height * LID_DOME, radius);
      body.faceDown.scale.set(radius, radius, 1);
      body.faceDown.position.y = -0.001;
      layers.group.position.set(-side, whole ? height * 2 - 0.03 : bottom, side);
      layers.update({
        butterId: p.butterId,
        cheeseId: p.cheeseId,
        thickness: p.thickness,
        toasted,
        toppingId: p.toppingId,
        spread: whole ? WHOLE_SPREAD : 1,
      });
    },
    dispose: () => {
      body?.dispose();
      layers.dispose();
      board.userData.dispose();
    },
  };
};
