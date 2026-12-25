import * as THREE from '../../../three/three.module.min.js';
import { TAN_HALF_VIEW } from './measures.js';

const createRock = () => {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const positions = geometry.attributes.position;
  const vertex = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i);
    const hash = Math.sin(vertex.x * 12.9898 + vertex.y * 78.233 + vertex.z * 37.719) * 43758.5453;
    vertex.multiplyScalar(0.72 + 0.5 * (hash - Math.floor(hash)));
    positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: 0x7a4a34,
      emissive: 0x3a1206,
      emissiveIntensity: 0.6,
      roughness: 1,
      metalness: 0,
      flatShading: true,
    }),
  );
};

const TRAIL_VERTEX = `attribute float life;
attribute float sz;
uniform float uPx;
varying float vL;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vL = life;
  gl_PointSize = sz * uPx * life * (220.0 / max(0.5, -mv.z));
}`;

const TRAIL_FRAGMENT = `varying float vL;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r) * vL;
  gl_FragColor = vec4(mix(vec3(1.0, 0.32, 0.08), vec3(1.0, 0.9, 0.62), vL), a);
}`;

const createTrail = count => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('life', new THREE.BufferAttribute(new Float32Array(count), 1));
  geometry.setAttribute('sz', new THREE.BufferAttribute(new Float32Array(count), 1));
  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { uPx: { value: 1 } },
      vertexShader: TRAIL_VERTEX,
      fragmentShader: TRAIL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  points.frustumCulled = false;
  return points;
};

export const createMeteor = () => {
  const rock = createRock();
  const trail = createTrail(160);
  const { position: spots, life, sz: sizes } = trail.geometry.attributes;
  const origin = new THREE.Vector3();
  const axis = new THREE.Vector3();
  let head = 0;

  const leaveSpark = () => {
    head = (head + 1) % life.count;
    spots.setXYZ(
      head,
      rock.position.x + (Math.random() - 0.5) * 0.12,
      rock.position.y + (Math.random() - 0.5) * 0.12,
      rock.position.z + (Math.random() - 0.5) * 0.12,
    );
    life.array[head] = 1;
    sizes.array[head] = 0.6 + Math.random() * 0.6;
  };

  return {
    parts: [rock, trail],
    setPixelRatio: ratio => {
      trail.material.uniforms.uPx.value = ratio;
    },
    launch: camera => {
      camera.updateMatrixWorld();
      const matrix = camera.matrixWorld.elements;
      const distance = 3.2;
      origin
        .copy(camera.position)
        .addScaledVector(axis.set(-matrix[8], -matrix[9], -matrix[10]), distance)
        .addScaledVector(
          axis.set(matrix[0], matrix[1], matrix[2]),
          1.3 * distance * TAN_HALF_VIEW * camera.aspect,
        )
        .addScaledVector(
          axis.set(matrix[4], matrix[5], matrix[6]),
          -1.05 * distance * TAN_HALF_VIEW,
        );
      rock.position.copy(origin);
      rock.scale.setScalar(0.3);
      rock.visible = true;
    },
    fly: (progress, target, delta) => {
      rock.position.lerpVectors(origin, target, Math.pow(progress, 1.7));
      rock.rotation.x += delta * 2.1;
      rock.rotation.y += delta * 1.4;
      for (let i = 0; i < 3; i++) leaveSpark();
      spots.needsUpdate = true;
      sizes.needsUpdate = true;
    },
    hide: () => {
      rock.visible = false;
    },
    coolTrail: delta => {
      for (let i = 0; i < life.count; i++)
        if (life.array[i] > 0) life.array[i] = Math.max(0, life.array[i] - delta / 0.75);
      life.needsUpdate = true;
    },
    reset: () => {
      rock.visible = false;
      life.array.fill(0);
      life.needsUpdate = true;
    },
  };
};
