import { createSteam } from '../bun/puffs.js';
import { LAYERS } from '../stage/toon-kit.js';

const PUFFS = 8;
const STEAM_SECONDS = 1.8;
const GAP = 0.2;

export const createToastSteam = (stage, motion) => {
  const { carrier, anchors, bun, kit } = stage;
  const [overBun, overPan] = [carrier, anchors.pan].map(parent => {
    const steam = createSteam(kit, PUFFS);
    parent.add(kit.layer(steam.mesh, LAYERS.puff));
    return steam;
  });
  let stop = null;

  const rise = (steam, y) => {
    let clock = 0;
    let gap = 0;
    stop?.();
    stop = motion.run(dt => {
      clock += dt;
      gap -= dt;
      const isRising = clock < STEAM_SECONDS;
      if (isRising && gap <= 0) {
        steam.emit(Math.sin(clock * 7) * 0.2, y, Math.cos(clock * 5) * 0.1, 0.11);
        gap = GAP;
      }
      const isVisible = steam.step(dt);
      return isRising || isVisible;
    });
  };

  return {
    rise: () => {
      if (motion.still) return;
      rise(overBun, bun.userData.form.height + 0.1);
      rise(overPan, 0.2);
    },
    dispose: () => {
      overBun.dispose();
      overPan.dispose();
    },
  };
};
