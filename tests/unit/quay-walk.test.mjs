import { createStride } from '../../site/havet/quay/stride.js';
import { createWalking } from '../../site/havet/quay/walking.js';
import { cameraAt } from '../../site/havet/quay/camera.js';
import { frameOf } from '../../site/havet/quay/framing.js';
import { BOUNDS } from '../../site/havet/quay/set.js';
import { createSuite } from '../support/suite.mjs';

const { check, finish } = createSuite();
const FRAME_TIME = 1 / 60;

const way = { exit: -600, sign: -210, end: 1540, stops: [-210, 940, 1240, 1392, 1540], speed: 900 };

const strideAt = spot => {
  const stride = createStride(way);
  stride.put(spot);
  return stride;
};
const walk = (stride, seconds) => {
  let out = 0;
  for (let i = 0; i < seconds / FRAME_TIME; i++) out += stride.update(FRAME_TIME) ? 1 : 0;
  return out;
};

const tapped = strideAt(1240);
tapped.step(-1);
walk(tapped, 2);
check('a tap steps to the next stop', tapped.arrived() && tapped.target === 940, tapped.at);
tapped.step(-1);
walk(tapped, 3);
check('and the next to the sign', tapped.target === way.sign, tapped.at);
tapped.step(-1);
check('a push from the sign leads out, once', walk(tapped, 3) === 1, tapped.at);
tapped.step(1);
walk(tapped, 3);
check('and he can come back in', tapped.at > way.sign - 1, tapped.at);

const held = strideAt(1240);
held.hold(-1);
check('held, he walks straight out', walk(held, 4) === 1, held.at);

const dragged = strideAt(100);
dragged.grab();
dragged.dragBy(900);
const outByDrag = walk(dragged, 1);
dragged.letGo(2000);
check(
  'a drag stops at the sign',
  outByDrag + walk(dragged, 2) === 0 && Math.abs(dragged.at - way.sign) < 1,
  dragged.at,
);
dragged.grab();
dragged.dragBy(250);
walk(dragged, 0.3);
dragged.letGo(900);
check('and a new one goes on', walk(dragged, 2) === 1, dragged.at);

const gripped = strideAt(900);
gripped.grab();
gripped.dragBy(100);
walk(gripped, 0.2);
check('the quay is close behind a finger', gripped.at < 815 && gripped.at > 805, gripped.at);
gripped.put(900);
gripped.dragBy(100);
walk(gripped, 1);
check('put down, he is out of the hand', gripped.at === 900, gripped.at);

const thrown = strideAt(900);
thrown.grab();
thrown.dragBy(100);
walk(thrown, 0.3);
thrown.letGo(600);
walk(thrown, 2);
check('a throw coasts on', thrown.at < 600 && thrown.at > 500, thrown.at);

const right = strideAt(1240);
right.hold(1);
walk(right, 2);
check('the other end is a wall', way.end - right.at < 0.5, right.at);

const slow = createWalking({ sound() {}, onArrive() {}, onExit() {} });
slow.put(900);
slow.grab();
let changes = 0;
for (let i = 1; i <= 180; i++) {
  const { moving } = slow.hero;
  slow.dragBy(Math.round(-i / 4));
  slow.update(FRAME_TIME, false);
  if (slow.hero.moving !== moving) changes++;
}
check('his legs do not stutter behind a slow finger', changes === 1, changes);
slow.letGo(0);
for (let i = 0; i < 90; i++) slow.update(FRAME_TIME, false);
check('and they stand when he does', !slow.hero.moving && slow.hero.facing === 1, slow.hero.facing);

const heard = [];
const jumper = createWalking({ sound: name => heard.push(name), onArrive() {}, onExit() {} });
jumper.put(900);
for (const frames of [20, 60]) {
  jumper.jump();
  for (let i = 0; i < frames; i++) jumper.update(FRAME_TIME, false);
}
check('a jump is heard going up and coming down', heard.join() === 'hop,land', heard.join());

// A window, and how wide the figure is in the street there.
const sizes = [
  ['phone', { width: 390, height: 844 }, 69.9],
  ['small phone', { width: 320, height: 568 }, 55.4],
  ['phone held sideways', { width: 844, height: 390 }, 60.5],
  ['computer', { width: 1440, height: 900 }, 88.3],
  ['wide screen', { width: 3440, height: 1440 }, 144],
];
for (const [name, size, figure] of sizes) {
  const frame = frameOf(size, figure);
  const view = { width: frame.width, tall: frame.tall, frame };
  const steps = [];
  for (let x = BOUNDS.exit; x < BOUNDS.walkTo; x += 5)
    steps.push((cameraAt(x + 5, view) - cameraAt(x, view)) / 5);
  const turns = steps.slice(1).map((step, i) => Math.abs(step - steps[i]));
  check(`${name}: the camera never goes back`, Math.min(...steps) >= 0, Math.min(...steps));
  check(`${name}: and has no jolt`, Math.max(...turns) < 0.05, Math.max(...turns));
  const gone = BOUNDS.exit + 70 - (cameraAt(BOUNDS.exit, view) - view.width / 2);
  check(`${name}: he is out of the picture when he leaves`, gone < 0, gone);
}

finish();
