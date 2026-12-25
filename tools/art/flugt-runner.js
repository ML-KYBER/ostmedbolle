import { figure } from './flugt-runner/figure.js';
import { poses } from './flugt-runner/poses.js';

const runner = poses.map(frame => ({ ...frame, draw: () => figure(frame.pose) }));
export { effects, pickups } from './flugt-runner/effects.js';
export { hats, mounts, crownMount } from './flugt-runner/mounts.js';
export { figure } from './flugt-runner/figure.js';
export { runner };
