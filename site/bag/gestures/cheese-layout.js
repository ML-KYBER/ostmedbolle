export const MM = 0.13;
export const SLAB = { x: -0.3, z: 1.0, length: 1.7, depth: 0.44, height: 0.2 };
export const X0 = SLAB.x - SLAB.length / 2;
export const RULER = { x: -0.5, z: 1.56, length: 1.4, depth: 0.18, height: 0.04 };
export const TIP_REST = 1.3;
export const NEAR = SLAB.z + SLAB.depth / 2;
export const FAR = SLAB.z - SLAB.depth / 2;
export const TRAVEL = TIP_REST - (FAR - 0.06);
export const ROW = { z: 1.02, step: 0.52, length: 0.46, height: 0.2, depth: 0.36 };

export const slicerX = mm => X0 + mm * MM;
