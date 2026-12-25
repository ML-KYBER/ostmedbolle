import * as THREE from '../../assets/three/three.module.min.js';
import { planetTexture } from './textures.js';

const PLANET_VERTEX =
  'varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying vec3 vL;' +
  'void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.0);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);vL=normalize(-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}';
const PLANET_FRAGMENT =
  'uniform sampler2D uMap;varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying vec3 vL;' +
  'void main(){vec3 n=normalize(vN);vec3 c=texture2D(uMap,vUv).rgb;float d=dot(n,normalize(vL));float l=smoothstep(-0.08,0.7,d);float rim=pow(1.0-max(dot(n,normalize(vV)),0.0),3.0)*smoothstep(-0.3,0.5,d);' +
  'gl_FragColor=vec4(c*(0.05+1.05*l)+vec3(1.0,0.62,0.35)*rim*0.55,1.0);\n#include <colorspace_fragment>\n}';
const ATMOSPHERE_FRAGMENT =
  'varying vec3 vN;varying vec3 vV;varying vec3 vL;' +
  'void main(){vec3 n=normalize(vN);float g=pow(clamp(-dot(n,normalize(vV))/0.42,0.0,1.0),1.8);float l=smoothstep(-0.4,0.6,dot(n,normalize(vL)));gl_FragColor=vec4(vec3(1.0,0.6,0.32)*g*l*1.1,1.0);}';

const createMaterials = () => {
  const made = {};
  return (priceClass, variant) => {
    const key = `${priceClass}${variant}`;
    made[key] ??= new THREE.ShaderMaterial({
      uniforms: { uMap: { value: planetTexture(priceClass, variant) } },
      vertexShader: PLANET_VERTEX,
      fragmentShader: PLANET_FRAGMENT,
    });
    return made[key];
  };
};

export const createBodies = planets => {
  const bodyGeometry = new THREE.SphereGeometry(1, 48, 32);
  const moonGeometry = new THREE.SphereGeometry(1, 20, 14);
  const atmosphereMaterial = new THREE.ShaderMaterial({
    vertexShader: PLANET_VERTEX,
    fragmentShader: ATMOSPHERE_FRAGMENT,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const materialFor = createMaterials();

  const createMoon = (planet, index) => {
    const pivot = new THREE.Group();
    const moon = new THREE.Mesh(moonGeometry, materialFor('floede', 0));
    moon.scale.setScalar(Math.max(0.14, planet.radius * 0.24));
    moon.position.x = planet.radius * 1.9 + index * 0.6;
    pivot.rotation.set(0.5 * index, index * 2.1, 0.25);
    pivot.add(moon);
    return { pivot, speed: 0.5 / (1 + index * 0.4) };
  };

  return planets.map(planet => {
    const group = new THREE.Group();
    const body = new THREE.Mesh(bodyGeometry, materialFor(planet.priceClass, planet.variant));
    const atmosphere = new THREE.Mesh(bodyGeometry, atmosphereMaterial);
    body.scale.setScalar(planet.radius);
    atmosphere.scale.setScalar(planet.radius * 1.1);
    body.rotation.z = atmosphere.rotation.z = 0.3;
    group.add(body, atmosphere);
    const moons = Array.from({ length: planet.moons }, (_, index) => createMoon(planet, index));
    for (const { pivot } of moons) group.add(pivot);
    return { group, body, moons };
  });
};

export const createSelectionRing = () => {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.3, 1.37, 64),
    new THREE.MeshBasicMaterial({
      color: 0xffb43f,
      side: THREE.DoubleSide,
      transparent: true,
      depthTest: false,
    }),
  );
  ring.renderOrder = 5;
  ring.visible = false;
  return ring;
};
