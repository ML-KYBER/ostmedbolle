export const CORE_RADIUS = 1.4;
export const RAMP_RADIUS = 2.4;
export const WALK_RADIUS = 1.9;
export const WALL_THICKNESS = 0.22;
export const SLAB_THICKNESS = 0.16;
export const PARAPET_HEIGHT = 0.35;
export const RAILING_HEIGHT = 1;
export const WALKER_HEIGHT = 1;
export const LINE = 0.032;
export const DADO_HEIGHT = 0.56;

export const NICHE = {
  ledgeHeight: 1.12,
  width: 0.46,
  straight: 0.3,
  ledgeWidth: 0.56,
  ledgeDepth: 0.3,
  ledgeRim: 0.035,
  bunOut: 0.17,
};

export const WINDOW = { every: 3, half: 0.4, sill: 0.85, straight: 0.62 };
export const TALL_WINDOW = { half: 0.46, sill: 0.35, straight: 1.7 };
export const DOOR = { slot: -5.4, half: 0.52, sill: 0, straight: 0.9 };

export const PLATFORM_SLOTS = 10;
export const DRUM_HEIGHT = 1.95;
export const PLINTH_HEIGHT = 0.5;
export const TOP_BUN_HEIGHT = DRUM_HEIGHT + PLINTH_HEIGHT;
export const TOP_BUN_SCALE = 1.7;

export const polar = (radius, angle, y) => [radius * Math.sin(angle), y, radius * Math.cos(angle)];
export const outward = angle => [Math.sin(angle), 0, Math.cos(angle)];
export const inward = angle => [-Math.sin(angle), 0, -Math.cos(angle)];
export const along = angle => [Math.cos(angle), 0, -Math.sin(angle)];
