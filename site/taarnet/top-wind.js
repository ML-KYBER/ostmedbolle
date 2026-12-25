import * as THREE from '../assets/three/three.module.min.js';
import { NICHES_PER_TURN } from './scene/layout.js';
import { DRUM_HEIGHT, polar } from './scene/measures.js';

const PENNANT = { aside: -0.98, pole: 1.3 };
const SWING = 0.075;
const FOLD = 0.05;
const REACH_SLOTS = 14;

const HEAD = `
uniform float uTime;
uniform vec3 uPole;
uniform vec3 uFly;
uniform vec3 uOut;
uniform float uMid;
`;

const WAVE = `
vec3 gap = position - uPole;
float along = dot(gap, uFly);
float cloth = smoothstep(0.04, 0.5, along) * (1.0 - smoothstep(0.62, 0.78, along));
float inside = step(abs(dot(gap, uOut)), 0.06) * step(abs(gap.y - uMid), 0.38);
float ripple = sin(uTime * 4.4 - along * 11.0);
transformed.y += ripple * ${SWING} * cloth * inside;
transformed += uFly * (ripple * 0.5 - 0.5) * ${FOLD} * cloth * inside;
`;

export const createWind = (group, layout) => {
  const turn = Math.floor((layout.topSlot + NICHES_PER_TURN) / NICHES_PER_TURN),
    mesh = group.children.find(child => child.name === `flat-${turn}`);
  if (!mesh) return { active: () => false, set: () => {}, dispose: () => {} };
  const { angle, y } = layout.at(layout.topSlot),
    deck = y + DRUM_HEIGHT,
    side = [Math.cos(angle), 0, -Math.sin(angle)],
    foot = polar(0.25, angle, deck),
    pole = foot.map((value, k) => value + side[k] * PENNANT.aside),
    time = { value: 0 },
    material = mesh.material.clone();
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = time;
    shader.uniforms.uPole = { value: new THREE.Vector3(...pole) };
    shader.uniforms.uFly = { value: new THREE.Vector3(...side).negate() };
    shader.uniforms.uOut = { value: new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)) };
    shader.uniforms.uMid = { value: deck + PENNANT.pole - 0.15 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${WAVE}`);
  };
  mesh.material = material;
  return {
    active: progress => progress > layout.topSlot - REACH_SLOTS,
    set: seconds => {
      time.value = seconds;
    },
    dispose: () => material.dispose(),
  };
};
