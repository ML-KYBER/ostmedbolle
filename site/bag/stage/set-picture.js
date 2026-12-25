import { loadImage } from '../dom.js';
import { PEOPLE } from './set-plan.js';
import { APPRENTICE_ORIGIN, SPRITE, placeFigure, use } from './svg.js';

const holdPlate = worker => {
  const hat = worker.querySelector('.hat');
  placeFigure(worker, PEOPLE.apprenticeHold, APPRENTICE_ORIGIN);
  worker.replaceChildren(use('laerling-ben'), use('laerling-hold'), ...(hat ? [hat] : []));
};

const standalone = (layer, defs, box, width, height) => {
  const copy = layer.cloneNode(true);
  const worker = copy.querySelector('.laerling');
  if (worker) holdPlate(worker);
  copy.setAttribute('viewBox', `${box.x} ${box.y} ${box.width} ${box.height}`);
  copy.setAttribute('width', width);
  copy.setAttribute('height', height);
  const text = new XMLSerializer()
    .serializeToString(copy)
    .replace(/href="[^"#]*#/g, 'href="#')
    .replace(/>/, `>${defs}`);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
};

export const createSetPicture = (layers, values) => {
  let sprite = null;

  const defsWithValues = () =>
    sprite
      .slice(sprite.indexOf('<defs>'), sprite.indexOf('</defs>') + '</defs>'.length)
      .replace(
        /var\(--([a-z-]+),\s*([^)]+)\)/g,
        (_, name, fallback) => values.get(name) ?? fallback,
      );

  return async (box, width, height) => {
    sprite ??= await fetch(SPRITE).then(response => response.text());
    const defs = defsWithValues();
    return Promise.all(layers.map(layer => loadImage(standalone(layer, defs, box, width, height))));
  };
};
