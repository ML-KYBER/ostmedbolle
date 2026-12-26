import { clamp } from '../../../assets/js/core/numbers.js';
import { near } from '../draw.js';

const zigzag = t => 1 - 4 * Math.abs((((t % 1) + 1) % 1) - 0.5);

const COURSES = [
  t => [-330 + 130 * Math.sin(t * 0.14), 128 + 4 * Math.sin(t)],
  t => [410 + 270 * Math.sin(t * 0.27 + 2.6), 74],
  t => [-800 + 210 * zigzag(t * 0.1), 108 + 34 * zigzag(t * 0.31)],
];
export const ROCK = { x: 430, y: 96 };
export const HARBOUR = { x: 1130, y: 150 };
const SLOTS = [
  [985, 178],
  [800, 146],
  [1130, 226],
];
const SAIL = 330;

export const createShips = stage => {
  const fill = [1.8, 1.5, 1.25, 1][Math.min(3, stage.easy)];
  const ships = COURSES.map((course, kind) => ({
    kind,
    course,
    x: 0,
    y: 0,
    vx: 1,
    ring: 0,
    state: kind ? 'waiting' : 'lost',
    toot: 9,
    joy: 0,
    clock: 0,
  }));
  let wait = 1.2;

  const lost = () => ships.filter(ship => ship.state === 'lost');
  const left = () => ships.filter(ship => ship.state === 'lost' || ship.state === 'waiting').length;

  const toot = ship => {
    ship.toot = 0;
    stage.sound('toot', { rate: [0.9, 0.7, 1.2][ship.kind], volume: 0.7 });
  };

  const callOut = () => {
    const ship = lost()[0] ?? ships.find(({ state }) => state === 'waiting');
    if (ship.state === 'waiting') Object.assign(ship, { state: 'lost', loud: 2 });
    wait = 4.2;
    toot(ship);
  };

  const drift = (ship, dt, hit, onFound) => {
    ship.clock += dt * (stage.still ? 0.7 : 1);
    [ship.x, ship.y] = ship.course(ship.clock);
    const seen = ship.state === 'lost' && hit(ship);
    ship.seen = near(ship.seen ?? 0, seen ? 1 : 0, 9, dt);
    ship.ring = clamp(ship.ring + (seen ? dt / fill : -dt * 0.16));
    if (ship.ring < 1) return;
    ship.state = 'homeward';
    ship.joy = 1.4;
    ship.toot = 0;
    wait = 1.6;
    onFound(ship);
  };

  const sailHome = (ship, dt) => {
    const [x, y] = SLOTS[ship.kind];
    const far = Math.hypot(x - ship.x, y - ship.y);
    const move = Math.min(far, SAIL * dt * clamp(far / 90, 0.25, 1));
    if (far < 4) {
      ship.state = 'home';
      return;
    }
    ship.x += ((x - ship.x) / far) * move;
    ship.y += ((y - ship.y) / far) * move;
  };

  return {
    ships,
    lost,
    left,
    toot,
    step(dt, hit, onFound) {
      wait -= dt;
      if (wait <= 0 && left()) callOut();
      for (const ship of ships) {
        ship.toot += dt;
        ship.joy = Math.max(0, ship.joy - dt);
        const before = ship.x;
        if (ship.state === 'lost' || ship.state === 'waiting') drift(ship, dt, hit, onFound);
        else if (ship.state === 'homeward' && ship.joy < 0.5) sailHome(ship, dt);
        if (Math.abs(ship.x - before) > 0.01)
          ship.vx = near(ship.vx, Math.sign(ship.x - before), 6, dt);
      }
    },
  };
};
