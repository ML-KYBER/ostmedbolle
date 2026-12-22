import { THREE, materials } from '../kit.js';

export const ghostly = (
  group,
  { opacity = 0.6, glow = '#74f2df', shine = 0.25, ink = null } = {},
) => {
  const parts = [...group.children],
    body = materials.lit.clone(),
    line = materials.ink.clone(),
    mask = new THREE.MeshBasicMaterial({
      colorWrite: false,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 2,
    });
  body.transparent = true;
  body.opacity = opacity;
  body.color.set('#ffffff');
  body.emissive.set(glow);
  body.emissiveIntensity = shine;
  line.uniforms = { ...materials.ink.uniforms };
  if (ink) line.uniforms.uColour = { value: new THREE.Color(ink) };
  line.transparent = true;
  line.blending = THREE.CustomBlending;
  line.blendSrc = THREE.ConstantAlphaFactor;
  line.blendDst = THREE.OneMinusConstantAlphaFactor;
  line.blendAlpha = 1;
  for (const mesh of parts) {
    if (mesh.material === materials.ink) {
      mesh.material = line;
      mesh.renderOrder = 4;
    } else if (mesh.material === materials.lit) {
      const cover = new THREE.Mesh(mesh.geometry, mask);
      cover.renderOrder = 3;
      group.add(cover);
      mesh.material = body;
      mesh.renderOrder = 5;
    } else mesh.renderOrder = 6;
  }
  return (share, light = shine) => {
    body.emissiveIntensity = light;
    body.opacity = opacity * share;
    line.blendAlpha = share;
  };
};
