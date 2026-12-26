import { wornHat } from '../../assets/js/kiosk/hats.js';
import { PEOPLE } from './set-plan.js';
import { makeSvg } from '../../assets/js/core/elements.js';
import { APPRENTICE_ORIGIN, BAKER_ORIGIN, placeFigure, use } from './svg.js';

const hop = group => {
  group.classList.remove('hopper');
  group.getBoundingClientRect();
  group.classList.add('hopper');
};

const showPose = (group, pose, parts) => {
  const body = makeSvg('g', { class: 'krop' });
  body.append(...parts);
  group.replaceChildren(body);
  group.dataset.stilling = pose;
  hop(group);
};

const createBaker = group => {
  let shown = null;

  return pose => {
    if (pose === shown) return;
    shown = pose;
    placeFigure(group, PEOPLE.baker, BAKER_ORIGIN);
    showPose(group, pose, [use(`bager-${pose}`)]);
  };
};

const createApprentice = group => {
  let shown = null;
  let shownHat = null;

  return pose => {
    const hat = wornHat();
    if (pose === shown && hat === shownHat) return;
    shown = pose;
    shownHat = hat;
    const spot = pose === 'hold' ? PEOPLE.apprenticeHold : PEOPLE.apprentice;
    const parts = [use('laerling-ben'), use(`laerling-${pose}`)];
    if (hat) parts.push(use(`hat-${hat}`, { class: 'hat' }));
    placeFigure(group, spot, APPRENTICE_ORIGIN);
    showPose(group, pose, parts);
  };
};

export const createPeople = root => ({
  baker: createBaker(root.querySelector('.bager')),
  apprentice: createApprentice(root.querySelector('.laerling')),
});
