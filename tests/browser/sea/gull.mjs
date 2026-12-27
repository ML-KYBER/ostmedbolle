import { check } from './common.mjs';

const DEGREES = 180 / Math.PI;

/** Sails on, and says for every frame where the gull is seen from the top of the mast. */
const sail = (page, seconds) =>
  page.evaluate(async frames => {
    const voyage = window.havet.voyage();
    const { gull, ocean } = voyage;
    const { boat, scene } = ocean;
    const bird = () =>
      scene.children.find(({ position }) => position.x === gull.at.x && position.z === gull.at.z);
    const top = boat.group.position.clone();
    const tiltOf = node => {
      const up = top.clone().set(0, 1, 0).applyQuaternion(node.quaternion);
      return Math.acos(Math.min(1, up.y));
    };
    const seen = [];
    voyage.stop();
    for (let i = 1; i <= frames; i++) {
      voyage.step(1 / 60);
      boat.parts.perch.getWorldPosition(top);
      const [x, y, z] = [gull.at.x - top.x, gull.at.y - top.y, gull.at.z - top.z];
      seen.push({ x, y, z, boat: tiltOf(boat.group), bird: tiltOf(bird()) });
      if (i % 120 === 0) await new Promise(resolve => setTimeout(resolve));
    }
    return seen;
  }, seconds * 60);

const away = ({ x, y, z }) => Math.hypot(x, y, z);
const steps = seen =>
  seen.slice(1).map((now, i) => {
    const before = seen[i];
    return Math.hypot(now.x - before.x, now.y - before.y, now.z - before.z);
  });

export const gullOnMast = async ({ page, run, cast }) => {
  await cast();
  await run(`(v.takeOver?.(), o.motion.place(-60, -150, 0.4, 0), o.view.snap(at), 1)`);
  await page.locator('#laerred').focus();
  await page.keyboard.down('ArrowUp');
  await sail(page, 3);
  await run('(v.gull.jumpTo(at.x + 4, 7, at.z + 4), v.gull.perch(), 1)');
  const landing = await sail(page, 4);
  const down = landing.findIndex(moment => away(moment) < 0.1);
  check('gull: lands on the mast while the boat sails', down > 0 && down < 180, down);
  check(
    'gull: without a jump',
    Math.max(...steps(landing)) < 0.35,
    Math.max(...steps(landing)).toFixed(2),
  );
  const ride = [];
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowLeft']) {
    await page.keyboard.down(key);
    ride.push(...(await sail(page, 2)));
    await page.keyboard.up(key);
  }
  await page.keyboard.up('ArrowUp');
  const worst = Math.max(...ride.map(away));
  check('gull: his feet stay on the mast top', worst < 0.05, worst.toFixed(3));
  const steep = ride.reduce((most, now) => (now.boat > most.boat ? now : most));
  check('gull: also when the boat heels over', steep.boat * DEGREES > 12, steep.boat * DEGREES);
  check(
    'gull: and he leans with it',
    steep.bird > steep.boat * 0.6 && steep.bird < steep.boat,
    `${(steep.bird * DEGREES).toFixed(0)} of ${(steep.boat * DEGREES).toFixed(0)} degrees`,
  );
};
