import * as THREE from '../../../three/three.module.min.js';

const createRing = () =>
  new THREE.Mesh(
    new THREE.RingGeometry(1, 1.22, 72),
    new THREE.MeshBasicMaterial({
      color: 0xffb43f,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );

const createShard = (geometry, color) => {
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }),
  );
  mesh.visible = false;
  return { mesh, velocity: new THREE.Vector3(), turn: new THREE.Vector3() };
};

export const createExplosion = (sun, camera) => {
  const ring = createRing();
  const geometry = new THREE.TetrahedronGeometry(1);
  const shards = Array.from({ length: 36 }, (_, i) =>
    createShard(geometry, i % 3 ? 0xff8a2c : 0xffd36b),
  );

  return {
    parts: [...shards.map(shard => shard.mesh), ring],
    ignite: () => {
      const towardCamera = camera.position.clone().sub(sun.position).normalize();
      for (const { mesh, velocity, turn } of shards) {
        mesh.visible = true;
        mesh.position.copy(sun.position);
        velocity
          .set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1)
          .normalize()
          .addScaledVector(towardCamera, 1.3)
          .normalize()
          .multiplyScalar(20 + Math.random() * 28);
        turn.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3);
        mesh.scale.setScalar(sun.radius * (0.25 + Math.random() * 0.5));
        mesh.material.opacity = 1;
      }
      ring.visible = true;
      ring.position.copy(sun.position);
    },
    spread: (sinceImpact, spread, delta) => {
      ring.quaternion.copy(camera.quaternion);
      ring.scale.setScalar(sun.radius * (1.2 + 26 * spread));
      ring.material.opacity = Math.max(0, 1 - sinceImpact / 1.7);
      for (const { mesh, velocity, turn } of shards) {
        mesh.position.addScaledVector(velocity, delta);
        mesh.rotation.x += turn.x * delta;
        mesh.rotation.y += turn.y * delta;
        mesh.rotation.z += turn.z * delta;
        mesh.material.opacity = Math.max(0, 1 - sinceImpact / 2.4);
      }
    },
    reset: () => {
      ring.visible = false;
      for (const { mesh } of shards) mesh.visible = false;
    },
  };
};
