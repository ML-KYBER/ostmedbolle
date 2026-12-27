import { openVisitor } from '../../../support/visitor.mjs';
import { BASE, check } from '../common.mjs';
import { landed } from './place.mjs';

const MOMENTS = [0, 115, 230, 345];
const STREET = { walker: '.bollenaut', legs: '.ben use', body: '.krop use' };
const QUAY = { walker: '.kaj-helt', legs: '.bolle-ben', body: '.bolle-krop use' };

/** Both legs at four moments of a step, seen from the body and in parts of its width. */
const stepOf = (page, figure) =>
  page.evaluate(
    ([{ walker, legs, body }, moments]) => {
      const node = document.querySelector(walker);
      node.classList.toggle = () => true;
      node.classList.remove('baglaens');
      node.classList.add('gaar');
      const moving = node.getAnimations({ subtree: true });
      return moments.map(moment => {
        for (const animation of moving) {
          animation.pause();
          animation.currentTime = moment;
        }
        const middle = node.querySelector(body).getBoundingClientRect();
        return [...node.querySelectorAll(legs)].map(leg => {
          const box = leg.getBoundingClientRect();
          return [
            (box.left + box.width / 2 - middle.left) / middle.width,
            (box.bottom - middle.bottom) / middle.width,
            box.width / middle.width,
          ];
        });
      });
    },
    [figure, MOMENTS],
  );

const inStreet = async page => {
  const street = await openVisitor(page.context().browser(), BASE, {
    device: { viewport: page.viewportSize() },
  });
  await street.page.goto(BASE);
  await street.page.waitForSelector('.gade .bollenaut');
  await street.page.waitForTimeout(600);
  const step = await stepOf(street.page, STREET);
  await street.close();
  return step;
};

/** One figure walks through the whole universe: his step on the quay is his step in the street. */
export const legs = async (page, name) => {
  await landed(page);
  const [street, quay] = [await inStreet(page), await stepOf(page, QUAY)];
  const off = quay.flat(2).map((value, i) => Math.abs(value - street.flat(2)[i]));
  check(`${name}: four moments of both legs`, off.length === 24, off.length);
  check(
    `${name}: his step is the one from the street`,
    Math.max(...off) < 0.03,
    `off by ${Math.max(...off).toFixed(3)} of his width`,
  );
};
