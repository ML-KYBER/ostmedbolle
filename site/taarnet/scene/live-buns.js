import * as THREE from '../../assets/three/three.module.min.js';
import { TOP_BUN_SCALE } from './measures.js';
import { createPops } from './pops.js';

const POP = 0.38;

export const createLiveBuns = ({ niches, places, pool, rig, still, wake }) => {
  const { isTop, frameOf, liveIndices } = places;
  const best = { ...niches[niches.length - 1]?.sculpture, best: true };
  const pops = createPops(still);
  const flags = new Set();
  let shown = '';

  const bunAt = index => ({
    frame: frameOf(index, new THREE.Matrix4()),
    sculpture: isTop(index) ? best : niches[index].sculpture,
    grow: (isTop(index) ? TOP_BUN_SCALE : 1) * (1 + POP * pops.amount(index)),
    flagged: flags.has(index),
    backed: !isTop(index),
  });

  const keyOf = live => `${live[0]}-${live.length}-${rig.inside}`;

  const fill = (live = liveIndices()) => {
    shown = keyOf(live);
    pool.fill(live.map(bunAt));
  };

  const update = () => {
    const live = liveIndices();
    if (keyOf(live) !== shown || pops.any()) fill(live);
  };

  const setFlag = (index, on) => {
    if (on) flags.add(index);
    else flags.delete(index);
    fill();
    wake();
  };

  return { pops, fill, update, setFlag };
};
