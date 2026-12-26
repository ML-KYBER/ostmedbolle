import { smooth } from '../../assets/js/core/easing.js';
import { createTrail } from './cut-trail.js';
import { createBreadKnife } from './prop-bread-knife.js';

const SCALE = 0.85;
const HEIGHT = 0.12;
const REST = { x: -0.5, z: 0.95 };
const REST_TURN = Math.PI;
const RETURN_SECONDS = 0.3;
const DEMO = { from: -0.9, to: 0.9, z: 0.1, every: 3, sweep: 1.5, pause: 0.6, limit: 12 };

const turnToward = (from, to, share) => {
  let gap = (to - from) % (Math.PI * 2);
  if (gap > Math.PI) gap -= Math.PI * 2;
  if (gap < -Math.PI) gap += Math.PI * 2;
  return from + gap * share;
};

export const createKnifeHand = (stage, motion) => {
  const { group, dispose } = createBreadKnife(stage);
  const trail = createTrail(stage, stage.carrier);
  let heading = REST_TURN;
  let stopDemo = null;
  let stopReturn = null;
  group.scale.setScalar(SCALE);

  const place = (x, z, turn) => {
    group.position.set(x, HEIGHT, z);
    group.rotation.y = turn;
    stage.wake();
  };

  const rest = () => place(REST.x, REST.z, REST_TURN);

  const sweep = clock => {
    if (clock < DEMO.sweep) {
      const x = DEMO.from + (DEMO.to - DEMO.from) * smooth(clock / DEMO.sweep);
      place(x, DEMO.z, REST_TURN);
      trail.add(x + 0.05, DEMO.z);
      trail.fade(1);
      group.visible = true;
    } else if (clock > DEMO.sweep + DEMO.pause) {
      trail.clear();
      group.visible = false;
    }
  };

  return {
    height: HEIGHT,
    group,
    rest,
    demo: () => {
      let clock = 0;
      stopDemo = motion.run(dt => {
        clock += dt;
        if (clock <= DEMO.limit) return sweep(clock % DEMO.every);
        trail.clear();
        group.visible = true;
        rest();
        return false;
      });
    },
    take: () => {
      stopReturn?.();
      stopDemo?.();
      group.visible = true;
      trail.clear();
      trail.fade(1);
    },
    start: ({ x, z }) => {
      trail.clear();
      trail.add(x, z);
      place(x, z, heading);
    },
    draw: ({ x, z }, dx, dz) => {
      heading = turnToward(heading, Math.atan2(dz, -dx), 0.35);
      trail.add(x, z);
    },
    hold: ({ x, z }) => place(x, z, heading),
    bringBack: () => {
      const { x, z } = group.position;
      const from = heading;
      heading = REST_TURN;
      stopReturn = motion.tween(
        RETURN_SECONDS,
        part => {
          place(
            x + (REST.x - x) * part,
            z + (REST.z - z) * part,
            turnToward(from, REST_TURN, part),
          );
          trail.fade(1 - part);
        },
        {
          done: () => {
            trail.clear();
            trail.fade(1);
          },
        },
      );
    },
    dispose: () => {
      trail.dispose();
      dispose();
    },
  };
};
