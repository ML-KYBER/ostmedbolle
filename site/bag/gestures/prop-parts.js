import * as THREE from '../../assets/three/three.module.min.js';
import { LAYERS } from '../stage/toon-kit.js';

export const solid = (stage, geometry, rgb, line = true) => {
  const mesh = new THREE.Mesh(geometry, stage.kit.toon(rgb));
  return line ? stage.kit.outline(mesh) : mesh;
};

export const onTop = (stage, object) => {
  stage.kit.layer(object, LAYERS.top);
  return object;
};

export const dispose = object => {
  object.traverse(item => {
    if (!item.isMesh) return;
    item.geometry?.dispose();
    if (item.userData.hull) return;
    for (const material of [].concat(item.material ?? [])) material.dispose();
  });
  object.removeFromParent();
};

export const flat = (shape, depth) => {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  return geometry;
};

export const along = geometry => {
  geometry.rotateZ(-Math.PI / 2);
  return geometry;
};

export const smoothLine = (stage, mesh) => {
  const source = mesh.geometry.clone();
  const position = source.attributes.position;
  const box = new THREE.Box3().setFromBufferAttribute(position);
  const centre = box.getCenter(new THREE.Vector3());
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const out = new THREE.Vector3();
  const normals = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    out.fromBufferAttribute(position, i).sub(centre).divide(half).normalize();
    normals.set([out.x, out.y, out.z], i * 3);
  }
  source.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  const proxy = stage.kit.outline(new THREE.Mesh(source, mesh.material));
  mesh.add(proxy.children[0]);
  return mesh;
};
