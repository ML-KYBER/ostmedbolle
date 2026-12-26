import * as THREE from '../../assets/three/three.module.min.js';
import { symbolImage } from '../game/art.js';
import { seededFrom } from '../game/daily.js';
import { card } from '../models/kit.js';

const TONES = {
  day: { high: '#8fcbf2', middle: '#bfe3f9', low: '#e2f2fa', haze: '#c9e9f8' },
  night: { high: '#0a102b', middle: '#141f45', low: '#26346a', haze: '#26346a' },
};
const GREY = {
  day: { high: '#8d9bab', middle: '#a9b5c1', low: '#c3ccd4', haze: '#b4c0ca' },
  night: { high: '#0d1124', middle: '#191f38', low: '#2b3353', haze: '#2a3150' },
};
const NAMES = ['high', 'middle', 'low', 'haze'];
const DOME = 780;
const FAR = 600;

const CLOUDS = [
  [-2.7, 118, 100, 'sky-1'],
  [-2.05, 178, 74, 'sky-2'],
  [-1.5, 96, 82, 'sky-2'],
  [-0.85, 150, 104, 'sky-1'],
  [-0.24, 214, 66, 'sky-2'],
  [0.34, 124, 92, 'sky-1'],
  [1.05, 172, 78, 'sky-1'],
  [1.6, 104, 96, 'sky-2'],
  [2.2, 196, 70, 'sky-1'],
  [2.85, 138, 88, 'sky-2'],
];

const stars = () => {
  const spots = [];
  const shape = new THREE.BufferGeometry();
  const random = seededFrom('stjerner');
  for (let i = 0; i < 260; i++) {
    const turn = random() * Math.PI * 2;
    const up = 0.07 + 0.9 * random() ** 1.3;
    const flat = Math.sqrt(1 - up * up);
    spots.push(
      Math.cos(turn) * flat * DOME * 0.94,
      up * DOME * 0.94,
      Math.sin(turn) * flat * DOME * 0.94,
    );
  }
  shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  return new THREE.Points(
    shape,
    new THREE.PointsMaterial({
      color: '#fff3d0',
      size: 2.3,
      sizeAttenuation: false,
      fog: false,
      depthWrite: false,
      transparent: true,
    }),
  );
};

const createDome = uniforms =>
  new THREE.Mesh(
    new THREE.SphereGeometry(DOME, 24, 16),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      vertexShader:
        'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
          uniform vec3 high; uniform vec3 middle; uniform vec3 low; uniform vec3 haze;
          varying vec3 vWay;
          void main() {
            float up = normalize(vWay).y;
            vec3 tone = mix(haze, low, smoothstep(0.0, 0.035, up));
            tone = mix(tone, middle, smoothstep(0.03, 0.22, up));
            tone = mix(tone, high, smoothstep(0.18, 0.72, up));
            gl_FragColor = vec4(tone, 1.0);
            #include <colorspace_fragment>
          }`,
    }),
  );

export const createSky = async ({ scene, water, sunSide }) => {
  const group = new THREE.Group();
  const uniforms = Object.fromEntries(NAMES.map(name => [name, { value: new THREE.Color() }]));
  const dome = createDome(uniforms);
  const night = stars();
  const clouds = [];
  const here = new THREE.Color();
  const there = new THREE.Color();
  dome.renderOrder = -30;
  night.renderOrder = -29;
  group.add(dome, night);
  scene.add(group);
  scene.fog = new THREE.Fog('#c9e9f8', 140, 620);

  const images = await Promise.all(
    ['sky-1', 'sky-2', 'sol', 'maane'].map(id => symbolImage('gade', id, 2)),
  );
  const far = (image, width, height, turn, y) => {
    const thing = card(image, width, height);
    thing.material.fog = false;
    thing.position.set(-Math.sin(turn) * FAR, y, -Math.cos(turn) * FAR);
    thing.rotation.y = turn;
    group.add(thing);
    return thing;
  };
  const side = Math.atan2(-sunSide.x, -sunSide.y);
  const sun = far(images[2], 96, 96, side, 170);
  const moon = far(images[3], 78, 78, side, 178);
  sun.renderOrder = moon.renderOrder = -28;
  for (const [turn, y, width, id] of CLOUDS) {
    const thing = far(images[id === 'sky-1' ? 0 : 1], width, width * 0.45, turn, y);
    thing.renderOrder = -27;
    clouds.push({ thing, turn });
  }

  let dark = false;
  let grey = 0;
  let fog = 0;
  const paint = () => {
    const tones = TONES[dark ? 'night' : 'day'];
    const dull = GREY[dark ? 'night' : 'day'];
    const veil = Math.max(grey * 0.85, fog);
    for (const name of NAMES)
      uniforms[name].value.copy(here.set(tones[name]).lerp(there.set(dull[name]), veil));
    if (fog > 0)
      for (const name of NAMES) uniforms[name].value.lerp(there.set(dull.haze), fog * 0.9);
    water.uniforms.uHaze.value.copy(uniforms.haze.value);
    scene.fog.color.copy(uniforms.haze.value);
    const shown = 1 - fog;
    night.visible = dark && shown > 0.02;
    night.material.opacity = shown * (1 - grey * 0.8);
    sun.visible = !dark && shown > 0.02;
    moon.visible = dark && shown > 0.02;
    sun.material.opacity = shown * (1 - grey);
    moon.material.opacity = shown * (1 - grey * 0.7);
    for (const { thing } of clouds) {
      thing.visible = shown > 0.02;
      thing.material.opacity = shown;
      thing.material.color.set(dark ? '#46528a' : '#ffffff').lerp(there.set('#7f8b9a'), grey * 0.8);
    }
  };

  return {
    setNight(on) {
      dark = on;
      paint();
    },
    setWeather(nextGrey, nextFog) {
      if (Math.abs(nextGrey - grey) < 0.004 && Math.abs(nextFog - fog) < 0.004) return;
      grey = nextGrey;
      fog = nextFog;
      paint();
    },
    setReach(near, away) {
      scene.fog.near = near;
      scene.fog.far = away;
      water.uniforms.uFog.value.set(near, away);
    },
    update(dt, x, z) {
      group.position.set(x, 0, z);
      for (const cloud of clouds) {
        cloud.turn += dt * 0.0016;
        cloud.thing.position.x = -Math.sin(cloud.turn) * FAR;
        cloud.thing.position.z = -Math.cos(cloud.turn) * FAR;
        cloud.thing.rotation.y = cloud.turn;
      }
    },
  };
};
