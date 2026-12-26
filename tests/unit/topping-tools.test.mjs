import { setTimeout as sleep } from 'node:timers/promises';
import { createHandTools } from '../../site/bag/gestures/topping-tools.js';
import { createSuite } from '../support/suite.mjs';

const { check, begin, finish } = createSuite();

const NAMES = ['peber', 'salt', 'honning', 'syltetoej'];
const BUN = { x: 0.1, z: 0.2 };

const setUp = () => {
  const tools = Object.fromEntries(
    NAMES.map(name => [name, { visible: false, position: { set: () => {} } }]),
  );
  const hand = createHandTools({ wake: () => {} }, { level: 0 }, tools, false);
  return { hand, inSight: () => NAMES.filter(name => tools[name].visible).join(' ') };
};

begin('a touch the phone takes over');
for (const name of NAMES) {
  const { hand, inSight } = setUp();
  hand.show(name, BUN, 0.3);
  check(`${name} is held over the bun`, inSight() === name, inSight());
  hand.putAllAway(10);
  await sleep(40);
  check(`${name} is put away`, inSight() === '', inSight());
}

begin('from one tool to the next');
const { hand, inSight } = setUp();
hand.show('peber', BUN, 0.3);
hand.putAway('peber', 20);
hand.show('salt', BUN, 0.3);
await sleep(60);
check('the mill does not hang beside the shaker', inSight() === 'salt', inSight());
hand.putAway('salt', 20);
hand.show('salt', BUN, 0.3);
await sleep(60);
check('a tool used again stays', inSight() === 'salt', inSight());
hand.putAway('salt', 20);
hand.stop();
await sleep(60);
check('nothing happens after the step is left', inSight() === 'salt', inSight());

finish();
