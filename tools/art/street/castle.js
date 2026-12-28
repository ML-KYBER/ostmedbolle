import {
  castleBanner,
  castleGarland,
  castleGround,
  castleMountains,
  castleSky,
} from './castle-backdrop.js';
import {
  castleDoor,
  castleGatehouse,
  castleTowerA,
  castleTowerB,
  treasureRoute,
} from './castle-gate.js';
import { castleHall, castleKeep, castleRightTower, castleTurret } from './castle-keep.js';
import { PARCH, PARCH_LIGHT, parapet, pennant, pin } from './castle-kit.js';
import { sunGate } from './castle-sun.js';
import { piece } from './host.js';
import { drawbridge, moat, serpent } from './moat.js';
import { CHEESE, LEAF, ORANGE, SKY } from './paint.js';
import { box, seeded, shape } from './shapes.js';

export const castle = () => {
  let pinNo = 0;
  const castlePin = (...args) => piece(`pin-${++pinNo}`, pin(...args));
  const r = seeded(131);
  const doorsX = [738, 888];
  const back = castleSky();
  const mountains = castleMountains(r);
  const keep = castleKeep(r, castlePin);
  const rightTower = castleRightTower(r, castlePin);
  const hall = castleHall(r);
  const hallTop = parapet(r, 500, 960, 466, 500, 520, 11, PARCH);
  const sunny = sunGate();
  const route = treasureRoute();
  const gatehouse = castleGatehouse(r, castlePin);
  const pennants = pennant(204, 274, 96, ORANGE, r) + pennant(396, 274, 96, SKY, r);
  const gateTop = parapet(r, 180, 420, 222, 252, 270, 5, PARCH);
  const towerA = castleTowerA(r);
  const towerB = castleTowerB(r, castlePin);
  const banner = castleBanner(r);
  const ground = castleGround(r);
  const garland = castleGarland(r);
  return (
    back +
    mountains +
    keep +
    rightTower +
    hall +
    hallTop +
    castleTurret(r, castlePin, 813, LEAF, CHEESE) +
    route +
    doorsX.map((cx, i) => castleDoor(r, cx, i)).join('') +
    towerA +
    sunny +
    towerB +
    gatehouse +
    gateTop +
    pennants +
    garland +
    ground +
    moat() +
    drawbridge(300, 70, 72, 574) +
    serpent() +
    shape(box(508, 747, 664, 760, seeded(953), 24, 1), PARCH_LIGHT, 3.2) +
    banner
  );
};
