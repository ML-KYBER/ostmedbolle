import { distance } from '../game/places.js';

const WARN = 1.75;
const DOWN = 3;
const GONE = 3.4;
const TOUCH = 2.3;

export const createTentacles = ({ voyage, beast, easy, onHurt }) => {
  const { ocean, sound } = voyage;
  const { at } = ocean;
  const { head, arms } = beast;
  const plans = new Map();
  let safe = 0;

  const hurt = arm => {
    if (safe > 0) return;
    safe = 2.2;
    const dx = at.x - arm.x;
    const dz = at.z - arm.z;
    const far = Math.hypot(dx, dz) || 1;
    at.x += (dx / far) * 1.6;
    at.z += (dz / far) * 1.6;
    at.speed *= -0.45;
    at.heading += (Math.random() < 0.5 ? -1 : 1) * 0.35;
    sound.play('bump');
    ocean.rings.add(at.x, at.z, { size: 4.5 });
    onHurt();
  };

  const strike = (arm, plan) => {
    plan.up = true;
    const turn = Math.atan2(-(at.z - plan.z), at.x - plan.x);
    beast.raise(arm, { x: plan.x, z: plan.z, sweep: 0.55, curl: 0.7, turn });
    ocean.rings.add(plan.x, plan.z, { size: 6, life: 1.3 });
    sound.play('splash', { size: 0.8 });
  };

  const move = (arm, plan, warn, dt) => {
    plan.age += dt;
    const past = plan.over || plan.age > warn + DOWN;
    const wanted = plan.over || plan.age > warn + GONE ? 0 : 0.62;
    plan.dark += (wanted - plan.dark) * Math.min(1, dt * 4);
    beast.darken(arm.i, plan.x, plan.z, 1.6 + Math.min(1, plan.age / warn) * 2.6, plan.dark);
    if (!plan.up && !plan.over && plan.age > warn) strike(arm, plan);
    if (plan.up && past) beast.sink(arm);
    if (arm.rise > 0.3 && distance(arm, at) < TOUCH) hurt(arm);
    if (past && arm.rise < 0.04 && plan.dark < 0.02) {
      beast.darken(arm.i, 9999, 9999, 1, 0);
      plans.delete(arm);
    }
  };

  return {
    drop(pace) {
      for (const arm of arms) beast.sink(arm, pace);
      for (const plan of plans.values()) plan.over = true;
    },
    lash() {
      const arm = arms.find(one => one.rise < 0.04 && !plans.has(one));
      if (!arm) return;
      const lead = WARN * (0.75 + Math.random() * 0.4);
      const off = 1 + Math.random() * 3.4;
      const way = Math.random() * Math.PI * 2;
      const x = at.x - Math.sin(at.heading) * at.speed * lead + Math.cos(way) * off;
      const z = at.z - Math.cos(at.heading) * at.speed * lead + Math.sin(way) * off;
      if (ocean.shore.at(x, z) < 2.6 || distance({ x, z }, head) < 5) return;
      plans.set(arm, { x, z, age: 0, up: false, over: false, dark: 0 });
    },
    update(dt) {
      safe -= dt;
      const warn = WARN + easy() * 0.5;
      for (const [arm, plan] of plans) move(arm, plan, warn, dt);
    },
  };
};
