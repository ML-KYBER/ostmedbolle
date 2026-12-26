import { ball, createModel } from '../models/kit.js';
import { KRAKEN } from '../game/lines.js';

const bunModel = () => {
  const model = createModel().add(ball(0.62, 14, 9).scale(1, 0.72, 1), '#e8a552', { line: 2.2 });
  for (const [x, z] of [
    [0.1, 0.1],
    [-0.2, 0.22],
    [0.24, -0.16],
    [-0.12, -0.24],
    [0.32, 0.2],
  ])
    model.add(ball(0.055, 5, 4), '#fff1c4', { at: [x, 0.42, z], line: 0 });
  return model.build();
};

export const createGift = ({ voyage, beast }) => {
  const { ocean, at, radio, sound, crew } = voyage;
  const { head, arms } = beast;
  const home = ocean.places.get('storm');
  let bun = null;
  let age = 0;
  let thanked = false;

  const watchFromAside = () => {
    const dx = head.x - at.x;
    const dz = head.z - at.z;
    const far = Math.hypot(dx, dz) || 1;
    const asideX = -dz / far;
    const asideZ = dx / far;
    ocean.view.setShot({
      eye: [at.x + dx * 0.25 + asideX * 15, 5.2, at.z + dz * 0.25 + asideZ * 15],
      aim: [at.x + dx * 0.62, 2.4, at.z + dz * 0.62],
      lens: 44,
      pace: 0.7,
    });
  };

  const thank = () => {
    thanked = true;
    sound.play('cheese');
    beast.show(null, 1, 'glad');
    radio.say(KRAKEN.thanks, { who: 'krakost', urgent: true });
    arms.slice(0, 2).forEach((arm, i) => {
      const side = i ? 1 : -1;
      const { turn } = head;
      beast.raise(arm, {
        x: head.x + Math.cos(turn) * side * 5.4,
        z: head.z - Math.sin(turn) * side * 5.4,
        rise: 0.6,
        sweep: -0.1,
        curl: 1.5,
        turn: turn + (side > 0 ? Math.PI : 0),
        pace: 0.5,
      });
    });
  };

  return {
    give() {
      voyage.scene(true);
      bun = bunModel();
      ocean.scene.add(bun);
      if (ocean.camera.aspect > 1) watchFromAside();
      sound.play('wheel');
      crew.jump();
    },
    update(dt) {
      age += dt / 1.1;
      const share = Math.min(1, age);
      const y = 1.8 + share * 0.4 + Math.sin(share * Math.PI) * 4;
      bun.position.set(at.x + (head.x - at.x) * share, y, at.z + (head.z - at.z) * share);
      bun.rotation.x += dt * 5;
      bun.visible = share < 0.97;
      if (share >= 1 && !thanked) thank();
      if (thanked) home.live.calm = Math.min(1, home.live.calm + dt * 0.3);
      if (age < 4.4) return false;
      ocean.view.setShot(null);
      voyage.scene(false);
      return true;
    },
    remove() {
      if (bun) ocean.scene.remove(bun);
    },
  };
};
