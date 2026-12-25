import * as THREE from '../../assets/three/three.module.min.js';
import { CHEESES } from '../bake/options.js';
import { createBlock } from './cheese-look.js';
import { ROW } from './cheese-layout.js';
import { onTop } from './prop-parts.js';

export const createRow = (stage, carrier) => {
  const group = new THREE.Group();
  group.name = 'cheese-row';
  const blocks = CHEESES.map((cheese, i) => {
    const block = createBlock(stage, cheese.id, ROW);
    block.mesh.rotation.y = (i % 2 ? 0.1 : -0.08) * 1.2;
    onTop(stage, block.mesh);
    group.add(block.mesh);
    return block;
  });
  carrier.add(group);
  const middle = (CHEESES.length - 1) / 2;
  let grow = 1;
  let hidden = -1;

  const spot = i => ({ x: (i - middle) * ROW.step, z: ROW.z });

  const layout = focus => {
    blocks.forEach(({ mesh }, i) => {
      const near = Math.max(0, 1 - Math.abs(i - focus));
      const push = Math.sign(i - focus) * 0.06 * Math.min(1, Math.abs(i - focus));
      const size = (1 + 0.3 * near) * grow;
      mesh.position.set(spot(i).x + push, 0.07 * near, spot(i).z + 0.03 * near);
      mesh.scale.setScalar(Math.max(0.001, size));
      mesh.visible = grow > 0.01 && i !== hidden && (hidden < 0 || grow > 0.5);
    });
    stage.wake();
  };

  return {
    spot,
    layout,
    shrink: amount => {
      grow = amount;
    },
    hide: index => {
      hidden = index;
    },
    show: on => {
      group.visible = on;
    },
    dispose: () => {
      for (const block of blocks) {
        block.mesh.removeFromParent();
        block.dispose();
      }
      group.removeFromParent();
    },
  };
};
