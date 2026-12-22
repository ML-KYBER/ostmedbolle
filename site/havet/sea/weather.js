import * as THREE from '../../assets/three/three.module.min.js';
import { symbolImage } from '../game/art.js';
import { isDone, owns } from '../game/state.js';
import { card } from '../models/kit.js';

const CLEAR = { near: 150, far: 640 };
const FOG = { inner: 60, outer: 96, near: 5, far: 34, lamp: 46, hidden: 86 };
const STORM = { inner: 58, outer: 135 };
const DROPS = 220;

const smooth = (from, to, value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const createRain = () => {
  const spots = [],
    ends = [];
  for (let i = 0; i < DROPS; i++) {
    const x = (Math.random() - 0.5) * 34,
      y = Math.random() * 15,
      z = (Math.random() - 0.5) * 34;
    spots.push(x, y, z, x, y, z);
    ends.push(0, 1);
  }
  const shape = new THREE.BufferGeometry(),
    uniforms = {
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
  const canvas = document.createElement('canvas'),
    pen = canvas.getContext('2d');
  canvas.width = 640;
  canvas.height = 330;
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

const plainImage = image => {
  const canvas = document.createElement('canvas'),
    pen = canvas.getContext('2d');
  canvas.width = image.width;
  canvas.height = image.height;
  pen.drawImage(image, 0, 0);
  pen.globalCompositeOperation = 'source-in';
  pen.fillStyle = '#fffdf6';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
};

const between = (from, to, share) => from * (to / from) ** share;

export const createWeather = async ({ ocean, sound, still }) => {
  const { scene, sky, places } = ocean,
    storm = places.get('storm'),
    fog = places.get('seks'),
    { rain, uniforms } = createRain(),
    puffs = [],
    image = await symbolImage('gade', 'sky-1', 2),
    plain = plainImage(image),
    bow = card(rainbowImage(), 330, 170);
  let shower = 0,
    arc = 0,
    bolt = 4,
    grey = 0,
    mist = 0,
    lifted = 0;
  scene.add(rain, bow);
  bow.material.fog = false;
  bow.visible = false;

  for (let i = 0; i < 20; i++) {
    const turn = (i / 20) * Math.PI * 2 + (i % 2) * 0.1,
      away = i % 2 ? 66 : 53,
      width = 44 + (i % 3) * 9,
      tall = width * (i % 2 ? 0.46 : 0.6),
      puff = card(image, width, tall, { lift: -4 }),
      veil = card(plain, width, tall, { lift: -4 });
    puff.renderOrder = veil.renderOrder = 4;
    scene.add(puff, veil);
    puffs.push({ puff, veil, turn, away });
  }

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
      const at = ocean.at,
        toStorm = Math.hypot(at.x - storm.x, at.z - storm.z),
        toFog = Math.hypot(at.x - fog.x, at.z - fog.z),
        calm = storm.live.calm ?? 0,
        rough = (1 - smooth(STORM.inner, STORM.outer, toStorm)) * (1 - calm),
        thick = (1 - smooth(FOG.inner, FOG.outer, toFog)) * (1 - lifted);
      shower = Math.max(0, shower - dt);
      if (shower > 0 && shower <= dt * 2) arc = 26;
      arc = Math.max(0, arc - dt);
      const wet = Math.max(rough, smooth(0, 2.5, shower) * 0.55);
      grey += (Math.max(rough, wet * 0.75) - grey) * (1 - Math.exp(-dt / 0.8));
      mist += (thick - mist) * (1 - Math.exp(-dt / 0.6));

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
      if (arc > 0) {
        const turn = Math.atan2(-0.45, 0.9) + Math.PI;
        bow.position.set(at.x - Math.sin(turn) * 520, -8, at.z - Math.cos(turn) * 520);
        bow.rotation.y = turn;
        bow.material.opacity = smooth(0, 4, arc) * (1 - smooth(22, 26, arc)) * (1 - grey);
      }

      const drawn = smooth(FOG.outer - 4, FOG.outer + 26, toFog),
        thin = (1 - drawn) * (1 - smooth(0.6, 1, mist) * 0.72);
      for (const { puff, veil, turn, away } of puffs) {
        const spin = turn + time * 0.004,
          out = away * (1 + lifted * 1.7);
        puff.position.x = fog.x + Math.cos(spin) * out;
        puff.position.z = fog.z + Math.sin(spin) * out;
        puff.rotation.y = Math.atan2(at.x - puff.position.x, at.z - puff.position.z);
        veil.position.copy(puff.position);
        veil.rotation.y = puff.rotation.y;
        const near = Math.hypot(at.x - puff.position.x, at.z - puff.position.z);
        puff.material.opacity = drawn * (1 - lifted);
        veil.material.opacity = smooth(8, 34, near) * thin * (1 - lifted);
        puff.visible = puff.material.opacity > 0.01;
        veil.visible = veil.material.opacity > 0.01;
      }

      if (rough > 0.15 && !isDone('storm')) {
        bolt -= dt;
        if (bolt < 0) {
          bolt = 5 + Math.random() * 6;
          const which = Math.random() < 0.5 ? 0 : 1;
          storm.parts.bolt?.(which, true);
          setTimeout(() => storm.parts.bolt?.(which, false), still ? 500 : 230);
          setTimeout(() => sound.play('torden', { away: toStorm }), 350 + toStorm * 3);
        }
      }
      sound.loop('regn', wet * 0.9);
      sound.loop('vind', Math.max(rough, 0.18 + at.pace * 0.2) * (1 - mist * 0.7));
      sound.loop('taage', mist);
    },
  };
};
