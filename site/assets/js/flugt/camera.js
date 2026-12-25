const PLAY_WIDTH = 11,
  PLAY_HEIGHT = 12.5,
  ROOF = 11,
  AHEAD = 9,
  BEHIND = 2,
  LEAD = 0.8,
  ROOM_ABOVE = 0.58;

export const camera = {
  width: 0,
  height: 0,
  u: 1,
  ox: 0,
  gy: 0,
  x: 0,
  shakeX: 0,
  shakeY: 0,
  lift: 0,
  amp: 0,
  hudBottom: 64,
};

export function fitCamera(width, height) {
  const u = Math.min(width / PLAY_WIDTH, height / PLAY_HEIGHT),
    extra = Math.max(0, height - PLAY_HEIGHT * u);
  Object.assign(camera, { width, height, u, gy: extra * ROOM_ABOVE + ROOF * u });
  aim(7);
}

export function aim(speed) {
  const { width, u } = camera,
    lead = Math.min(1, Math.max(0, (speed - 7) / 7)) * LEAD * u;
  camera.ox = Math.max(BEHIND * u, Math.min(width * 0.3 - lead, width - AHEAD * u));
}

export const screenX = x => camera.ox + (x - camera.x) * camera.u;

export const screenY = y => camera.gy - y * camera.u;

export const worldLeft = () => camera.x - camera.ox / camera.u;

export const worldRight = () => camera.x + (camera.width - camera.ox) / camera.u;

export const aheadOnScreen = () => (camera.width - camera.ox) / camera.u;

export function reachAlpha(left, right) {
  const ahead = left - camera.x;
  if (ahead >= AHEAD || right < camera.x - BEHIND) return 0;
  return Math.min(1, AHEAD - ahead, right - (camera.x - BEHIND));
}

export const reachEnd = () => camera.x + AHEAD;

export function kick(amount) {
  camera.amp = Math.max(camera.amp, amount);
}

export function settleShake(dt, still) {
  camera.amp = still ? 0 : camera.amp * Math.exp(-dt * 9);
  if (camera.amp < 0.3) camera.amp = 0;
}

export function shakeAt(now) {
  const amp = camera.amp;
  camera.shakeX = amp ? Math.sin(now * 0.091) * amp * 0.8 + Math.sin(now * 0.037) * amp * 0.4 : 0;
  camera.shakeY = amp ? Math.cos(now * 0.083) * amp * 0.7 : 0;
}

const FLICKER = [
  [0, 1],
  [0.12, 1],
  [0.17, 0.35],
  [0.23, 0.95],
  [0.3, 0.9],
  [0.35, 0.2],
  [0.41, 0.65],
  [0.6, 0],
];

export function flicker(t) {
  for (let i = 1; i < FLICKER.length; i++)
    if (t <= FLICKER[i][0]) {
      const [t0, a0] = FLICKER[i - 1],
        [t1, a1] = FLICKER[i];
      return a0 + ((a1 - a0) * (t - t0)) / (t1 - t0);
    }
  return 0;
}
