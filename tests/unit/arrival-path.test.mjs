import { planWalk, walkIn, walkOn } from '../../site/assets/js/town/arrival/path.js';
import { createSuite } from '../support/suite.mjs';

const { part, finish } = createSuite();
const near = (one, other, within = 0.01) => Math.abs(one - other) < within;

const SCREENS = {
  desk: { width: 1440, house: 389, figure: 105, home: 432, signpost: -60 },
  wide: { width: 2560, house: 389, figure: 105, home: 700, signpost: -60 },
  tablet: { width: 820, house: 320, figure: 90, home: 250, signpost: -40 },
  phone: { width: 390, house: 210, figure: 60, home: 170, signpost: -30 },
  smallest: { width: 320, house: 190, figure: 54, home: 150, signpost: -30 },
};
const LIFT = 90;
const GATE = 1.875;

const stepsOf = ({ frames }) =>
  frames.slice(1).map((frame, i) => frame.spot - frame.gone - (frames[i].spot - frames[i].gone));

for (const [name, screen] of Object.entries(SCREENS)) {
  const check = part(name);
  const plan = planWalk(screen);
  const wall = (screen.width - screen.house * GATE) / 2;
  const [asked, known] = [walkIn(plan, true, LIFT), walkIn(plan, false, 0)];
  const on = walkOn(plan, LIFT);

  check('he stops just before the gate', plan.stop > wall && plan.stop < screen.width / 2, plan);
  check('the gate is clear of the signpost', plan.gap + screen.signpost > 9.99, plan.gap);
  check('the town waits outside', near(plan.away - plan.gap, screen.width - wall), plan.away);

  const [first] = asked.frames;
  check('he starts outside the left edge', first.spot + screen.figure / 2 < 0, first);
  const gate = asked.frames.at(-1);
  const [setsOff] = on.frames;
  check('he comes to the gate', near(gate.spot, plan.stop) && near(gate.gone, plan.away), gate);
  check(
    'and goes on from there',
    ['spot', 'gone', 'lift'].every(key => near(gate[key], setsOff[key])),
    [gate, setsOff],
  );

  for (const [way, { frames }] of Object.entries({ on, known })) {
    const { spot, gone, lift } = frames.at(-1);
    const isHome = near(spot, plan.home) && near(gone, 0) && near(lift, 0);
    check(`${way}: he ends in his place in the town`, isHome, frames.at(-1));
  }
  for (const [way, walk] of Object.entries({ asked, on, known })) {
    const steps = stepsOf(walk);
    const longest = (plan.speed * walk.duration) / 1000 / steps.length;
    check(`${way}: he never walks back`, Math.min(...steps) > -0.01, Math.min(...steps));
    check(`${way}: nor faster than his pace`, Math.max(...steps) < longest * 1.02, longest);
  }
  const { duration } = asked;
  check('the way in is short', duration > 4500 && duration < 7500, duration);
}
finish();
