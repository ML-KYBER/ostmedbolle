import { BRIDGE } from './hills.js';
import { trail } from './spray.js';

export const createEvents = (stage, pose) => {
  const { camera, particles, dom, lines } = stage;
  let quiet = 0;
  let drip = 0;
  let warned = 0;
  let crossed = false;

  const spray = (ride, count, force) => particles.burst(count, () => trail(ride, force));

  const reactions = {
    fly(ride) {
      stage.sound('fly', { rate: 0.9 + ride.speed / 1800 });
      quiet = 0;
    },
    good(ride, combo) {
      const { x, y, vx } = ride;
      pose.bounce(3.4);
      stage.sound('land-good', { rate: Math.min(1.8, 0.94 + combo * 0.09) });
      camera.bump(3);
      spray(ride, 16, 1.4);
      particles.add({
        kind: 'word',
        x: x + 30,
        y: y - 150,
        vx: vx * 0.8,
        vy: -70,
        life: 1,
        size: 40 + Math.min(4, combo) * 4,
        color: '#ffb43f',
        text: lines.glat[Math.min(lines.glat.length, combo) - 1],
      });
    },
    soft(ride) {
      pose.bounce(2.4);
      stage.sound('step');
      spray(ride, 6, 0.8);
    },
    bad(ride) {
      pose.bounce(6);
      stage.sound('land-bad');
      spray(ride, 14, 0.8);
      camera.bump(9);
      pose.freeze();
      if (!warned) dom.say(lines.navn, lines.skidt, 1700);
      warned = Math.max(warned, 1);
    },
    slice(ride, { x, y }) {
      stage.sound('crumb', { rate: 1 + ride.taken * 0.05 });
      particles.burst(9, () => ({
        kind: 'star',
        x,
        y,
        size: 9 + Math.random() * 9,
        life: 0.6,
        vx: (Math.random() - 0.3) * 420,
        vy: (Math.random() - 0.6) * 300,
        color: '#ffd27a',
      }));
    },
  };

  const leaveTrail = (dt, ride) => {
    drip += ride.melting * dt * 9;
    if (drip > 1) {
      drip = 0;
      particles.add({
        kind: 'drop',
        x: ride.x - 8,
        y: ride.y - 30,
        vx: ride.vx * 0.5,
        vy: -60,
        g: 900,
        size: 4.5,
        life: 0.5,
        color: '#ffe27f',
      });
    }
    if (ride.grounded && ride.speed > 430 && Math.random() < ride.speed / 5200)
      particles.add(trail(ride, ride.speed / 1100));
  };

  const tellMelting = (before, left) => {
    for (const mark of [0.75, 0.5, 0.25]) {
      if (before <= mark || left > mark) continue;
      stage.sound('melt', { rate: 1.3 - mark * 0.5 });
      if (mark !== 0.5) continue;
      dom.say(lines.navn, lines.smelter, 2400);
      dom.status(lines.melding.halv);
    }
  };

  const tellWay = ride => {
    if (!crossed && ride.x > BRIDGE[0]) {
      crossed = true;
      dom.say(lines.navn, lines.bro, 1900);
    }
    if (ride.time > 1.6) dom.hint(null);
    if (quiet > 25 && warned < 2) {
      warned = 2;
      dom.say(lines.navn, lines.hjælp, 4200);
    }
  };

  return {
    get quiet() {
      return quiet;
    },
    reset() {
      crossed = false;
      quiet = warned = 0;
    },
    react(ride, events) {
      for (const [name, value] of events) reactions[name]?.(ride, value);
    },
    follow(dt, ride, before) {
      quiet += dt;
      leaveTrail(dt, ride);
      tellMelting(before, ride.left);
      tellWay(ride);
    },
  };
};
