import { createFlour } from '../bun/puffs.js';
import { LAYERS } from '../stage/toon-kit.js';
import { inQuad, linear } from './motion.js';

const DROP_HEIGHT = 2.2;
const DROP_SECONDS = 0.3;
const WOBBLE_SECONDS = 0.55;
const PUFFS = 8;

export const createLanding = (stage, motion, onLand) => {
  const { bun, carrier, kit } = stage;
  const flour = createFlour(kit);
  let stopFlour = null;
  kit.layer(flour.mesh, LAYERS.puff);
  carrier.add(flour.mesh);

  const wobble = () =>
    motion.tween(
      WOBBLE_SECONDS,
      part => {
        const time = part * WOBBLE_SECONDS;
        const wave = Math.exp(-5 * time) * Math.cos(15 * time);
        bun.scale.set(1 + 0.18 * wave, 1 - 0.26 * wave, 1 + 0.18 * wave);
      },
      { ease: linear, done: () => bun.scale.set(1, 1, 1) },
    );

  const burst = () => {
    for (let i = 0; i < PUFFS; i++) {
      const turn = (i / PUFFS) * Math.PI * 2 + Math.random() * 0.4;
      const x = Math.cos(turn);
      const z = Math.sin(turn);
      const size = 0.08 + Math.random() * 0.06;
      flour.emit(x * 0.4, 0.1, z * 0.32, size, { vx: x * 0.55, vz: z * 0.45 });
    }
    stopFlour?.();
    stopFlour = motion.run(flour.step);
  };

  const land = () => {
    bun.position.y = 0;
    if (!motion.still) {
      wobble();
      burst();
    }
    onLand();
  };

  return {
    drop: () => {
      if (motion.still) return land();
      bun.position.y = DROP_HEIGHT;
      motion.tween(DROP_SECONDS, part => (bun.position.y = DROP_HEIGHT * (1 - part)), {
        ease: inQuad,
        done: land,
      });
    },
    dispose: () => {
      flour.dispose();
      bun.position.y = 0;
      bun.scale.set(1, 1, 1);
    },
  };
};
