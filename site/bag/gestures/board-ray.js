import * as THREE from '../../assets/three/three.module.min.js';

export const createRay = (stage, space) => {
  const { scene, camera } = stage.three;
  const { root } = space;
  const caster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane();
  const normal = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const hit = new THREE.Vector3();
  const lift = new THREE.Vector3();

  const ray = (clientX, clientY) => {
    const bounds = root.getBoundingClientRect();
    ndc.set(
      ((clientX - bounds.left) / bounds.width) * 2 - 1,
      -((clientY - bounds.top) / bounds.height) * 2 + 1,
    );
    scene.updateMatrixWorld();
    caster.setFromCamera(ndc, camera);
    return caster.ray;
  };

  const onPlane = (object, height, clientX, clientY) => {
    const line = ray(clientX, clientY);
    normal.set(0, 1, 0).transformDirection(object.matrixWorld);
    centre.set(0, height, 0).applyMatrix4(object.matrixWorld);
    plane.setFromNormalAndCoplanarPoint(normal, centre);
    if (!line.intersectPlane(plane, hit)) return null;
    return object.worldToLocal(hit.clone());
  };

  const project = (object, x, y, z) => {
    const bounds = root.getBoundingClientRect();
    scene.updateMatrixWorld();
    lift.set(x, y, z).applyMatrix4(object.matrixWorld);
    lift.project(camera);
    return {
      x: bounds.left + (lift.x * 0.5 + 0.5) * bounds.width,
      y: bounds.top + (-lift.y * 0.5 + 0.5) * bounds.height,
    };
  };

  const spotOf = (object, x, y, z) => {
    const at = project(object, x, y, z);
    return space.toSet(at.x, at.y);
  };

  return { onPlane, project, spotOf };
};
