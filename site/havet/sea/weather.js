import * as THREE from '../../assets/three/three.module.min.js';
import { makeCanvas } from '../../assets/js/core/pictures.js';
import { smoothstep } from '../../assets/js/core/easing.js';
import { symbolImage } from '../game/art.js';
import { distance } from '../game/places.js';
import { isDone, owns } from '../game/state.js';
import { card } from '../models/kit.js';
import { ease } from './easing.js';
import { createFogBank, plainImage } from './fog-bank.js';

const CLEAR = { near: 150, far: 640 };
const FOG = { inner: 60, outer: 96, near: 5, far: 34, lamp: 46, hidden: 86 };
const STORM = { inner: 58, outer: 135 };
const DROPS = 220;

const createRain = () => {
  const spots = [];
  const ends = [];
  for (let i = 0; i < DROPS; i++) {
    const x = (Math.random() - 0.5) * 34;
    const y = Math.random() * 15;
    const z = (Math.random() - 0.5) * 34;
    spots.push(x, y, z, x, y, z);
    ends.push(0, 1);
  }
  const shape = new THREE.BufferGeometry();
  const uniforms = {
    uTime: { value: 0 },
    uCentre: { value: new THREE.Vector3() },
    uShow: { value: 0 },
    uTone: { value: new THREE.Color('#e8f3ff') },
  };
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  shape.setAttribute('tail', new THREE.Float32BufferAttribute(ends, 1));
  const rain = new THREE.LineSegments(
    shape,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float tail;
        uniform float uTime;
        uniform vec3 uCentre;
        void main() {
          vec3 p = position;
          p.xz = mod(p.xz - uCentre.xz + 17.0, 34.0) - 17.0 + uCentre.xz;
          p.y = mod(p.y - uTime * 21.0, 15.0) + tail * 0.75;
          p.x += p.y * 0.13;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uTone;
        uniform float uShow;
        void main() {
          gl_FragColor = vec4(uTone, 0.62 * uShow);
          #include <colorspace_fragment>
        }`,
    }),
  );
  rain.frustumCulled = false;
  rain.visible = false;
  return { rain, uniforms };
};

const rainbowImage = () => {
  const [canvas, pen] = makeCanvas(640, 330);
  ['#d14e32', '#ff8a4c', '#ffd27a', '#8fcf9a', '#74c3ef', '#8f86c8'].forEach((tone, i) => {
    pen.strokeStyle = tone;
    pen.globalAlpha = 0.72;
    pen.lineWidth = 15;
    pen.beginPath();
    pen.arc(320, 330, 300 - i * 14.5, Math.PI, 0);
    pen.stroke();
  });
  return canvas;
};

const between = (from, to, share) => from * (to / from) ** share;

export const createWeather = async ({ ocean, sound, still }) => {
  const { scene, sky, places } = ocean;
  const storm = places.get('storm');
  const fog = places.get('seks');
  const { rain, uniforms } = createRain();
  const image = await symbolImage('gade', 'sky-1', 2);
  const veil = plainImage(image);
  const bow = card(rainbowImage(), 330, 170);
  let shower = 0;
  let arc = 0;
  let bolt = 4;
  let grey = 0;
  let mist = 0;
  let lifted = 0;
  scene.add(rain, bow);
  bow.material.fog = false;
  bow.visible = false;

  const bank = createFogBank({ ocean, place: fog, image, veil });

  const hangBow = at => {
    const turn = Math.atan2(-0.45, 0.9) + Math.PI;
    bow.position.set(at.x - Math.sin(turn) * 520, -8, at.z - Math.cos(turn) * 520);
    bow.rotation.y = turn;
    bow.material.opacity = smoothstep(0, 4, arc) * (1 - smoothstep(22, 26, arc)) * (1 - grey);
  };

  const thunder = (dt, away) => {
    bolt -= dt;
    if (bolt >= 0) return;
    bolt = 5 + Math.random() * 6;
    const which = Math.random() < 0.5 ? 0 : 1;
    storm.parts.bolt?.(which, true);
    setTimeout(() => storm.parts.bolt?.(which, false), still ? 500 : 230);
    setTimeout(() => sound.play('torden', { away }), 350 + away * 3);
  };

  return {
    get grey() {
      return grey;
    },
    get mist() {
      return mist;
    },
    lift(share) {
      lifted = share;
    },
    startShower() {
      shower = 14;
    },
    update(dt, time) {
      const at = ocean.at;
      const toStorm = distance(at, storm);
      const toFog = distance(at, fog);
      const calm = storm.live.calm ?? 0;
      const rough = (1 - smoothstep(STORM.inner, STORM.outer, toStorm)) * (1 - calm);
      const thick = (1 - smoothstep(FOG.inner, FOG.outer, toFog)) * (1 - lifted);
      shower = Math.max(0, shower - dt);
      if (shower > 0 && shower <= dt * 2) arc = 26;
      arc = Math.max(0, arc - dt);
      const wet = Math.max(rough, smoothstep(0, 2.5, shower) * 0.55);
      grey += (Math.max(rough, wet * 0.75) - grey) * ease(dt, 0.8);
      mist += (thick - mist) * ease(dt, 0.6);

      const lamp = owns('lanterne') ? FOG.lamp : FOG.far;
      sky.setWeather(grey, mist);
      sky.setReach(between(CLEAR.near, FOG.near, mist), between(CLEAR.far, lamp, mist));
      fog.model.group.visible = toFog < FOG.hidden || lifted > 0;
      ocean.water.uniforms.uGrey.value = grey;
      ocean.setSwell(0.95 + rough * 0.3 - mist * 0.62);

      uniforms.uShow.value = wet;
      rain.visible = wet > 0.02;
      uniforms.uTime.value = time;
      uniforms.uCentre.value.set(at.x, 0, at.z);

      bow.visible = arc > 0;
      if (arc > 0) hangBow(at);
      bank.update(time, { away: toFog, outer: FOG.outer, mist, lifted });
      if (rough > 0.15 && !isDone('storm')) thunder(dt, toStorm);
      sound.loop('regn', wet * 0.9);
      sound.loop('vind', Math.max(rough, 0.18 + at.pace * 0.2) * (1 - mist * 0.7));
      sound.loop('taage', mist);
    },
  };
};
