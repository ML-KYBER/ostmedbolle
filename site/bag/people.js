import { PEOPLE } from './set-plan.js';
import { APPRENTICE_ORIGIN, BAKER_ORIGIN, placeFigure } from './stage-set.js';

export const POSES = ['idle', 'point', 'cheer', 'wince', 'hold'];
const HATS = [
  'fest',
  'bager',
  'nisse',
  'viking',
  'ost',
  'krone',
  'sydvest',
  'dykker',
  'kaptajn',
  'maage',
];
const SVG = 'http://www.w3.org/2000/svg';
const SPRITE = `${new URL('./bageri.svg', import.meta.url).pathname}?v=2`;

const use = (id, className) => {
  const element = document.createElementNS(SVG, 'use');
  element.setAttribute('href', `${SPRITE}#${id}`);
  if (className) element.setAttribute('class', className);
  return element;
};

const slot = (root, className) => {
  const found = root.querySelector(`svg .${className}`);
  if (found) return found;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'bageri-folk');
  svg.setAttribute('viewBox', '-60 380 700 360');
  svg.setAttribute('aria-hidden', 'true');
  const group = document.createElementNS(SVG, 'g');
  group.setAttribute('class', `${className} figur`);
  svg.append(group);
  root.append(svg);
  return group;
};

const body = (...parts) => {
  const group = document.createElementNS(SVG, 'g');
  group.setAttribute('class', 'krop');
  group.append(...parts);
  return group;
};

const hop = group => {
  group.classList.remove('hopper');
  group.getBoundingClientRect();
  group.classList.add('hopper');
};

export const createPeople = root => {
  const bakerGroup = slot(root, 'bager'),
    apprenticeGroup = slot(root, 'laerling');
  let bakerPose = null,
    apprenticePose = null,
    apprenticeHat;

  const baker = (pose = 'idle') => {
    const next = POSES.includes(pose) ? pose : 'idle';
    if (next !== bakerPose) {
      bakerPose = next;
      placeFigure(bakerGroup, PEOPLE.baker, BAKER_ORIGIN);
      bakerGroup.replaceChildren(body(use(`bager-${next}`)));
      bakerGroup.dataset.stilling = next;
      hop(bakerGroup);
    }
    return bakerGroup;
  };

  const apprentice = (hat = null, pose = 'idle') => {
    const next = POSES.includes(pose) ? pose : 'idle',
      worn = HATS.includes(hat) ? hat : null;
    if (next !== apprenticePose || worn !== apprenticeHat) {
      apprenticePose = next;
      apprenticeHat = worn;
      placeFigure(
        apprenticeGroup,
        next === 'hold' ? PEOPLE.apprenticeHold : PEOPLE.apprentice,
        APPRENTICE_ORIGIN,
      );
      apprenticeGroup.replaceChildren(
        body(
          use('laerling-ben'),
          use(`laerling-${next}`),
          ...(worn ? [use(`hat-${worn}`, 'hat')] : []),
        ),
      );
      apprenticeGroup.dataset.stilling = next;
      hop(apprenticeGroup);
    }
    return apprenticeGroup;
  };

  return { baker, apprentice };
};
