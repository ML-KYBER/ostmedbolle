import * as THREE from '../../../three/three.module.min.js';

const createSpring = damping => {
  const offset = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  return {
    offset,
    velocity,
    step: delta => {
      velocity.addScaledVector(offset, -1.5 * delta).multiplyScalar(Math.exp(-damping * delta));
      offset.addScaledVector(velocity, delta);
    },
    reset: () => {
      offset.set(0, 0, 0);
      velocity.set(0, 0, 0);
    },
  };
};

export const createKnocks = () => {
  const blast = { offset: new THREE.Vector3(), velocity: new THREE.Vector3(), spinSpeed: 0 };
  const shove = createSpring(5);
  const twist = createSpring(3);
  const hits = [];
  const knocks = {
    spin: 0,
    twist: twist.offset,
    shoveSpeed: () => shove.velocity.length(),
    hitLater: hit => hits.push(hit),
  };

  const takeHits = (now, span) => {
    for (let i = hits.length - 1; i >= 0; i--) {
      if (hits[i].at > now) continue;
      shove.velocity.add(hits[i].shove).clampLength(0, Math.max(span, 1.5) * 4);
      twist.velocity.add(hits[i].twist);
      hits.splice(i, 1);
    }
  };

  knocks.blastAway = (from, source) => {
    blast.velocity.copy(from).sub(source).normalize().multiplyScalar(2.4);
    blast.spinSpeed = 1;
  };

  knocks.move = (position, { now, delta }, span) => {
    blast.offset.addScaledVector(blast.velocity, delta);
    blast.velocity.multiplyScalar(Math.pow(0.35, delta));
    position.add(blast.offset);
    takeHits(now, span);
    shove.step(delta);
    position.add(shove.offset);
    twist.step(delta);
    knocks.spin += blast.spinSpeed * delta * 2.4;
    blast.spinSpeed *= Math.pow(0.45, delta);
  };

  knocks.reset = () => {
    knocks.spin = 0;
    blast.spinSpeed = 0;
    blast.offset.set(0, 0, 0);
    blast.velocity.set(0, 0, 0);
    shove.reset();
    twist.reset();
    hits.length = 0;
  };

  return knocks;
};
