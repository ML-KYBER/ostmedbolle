import { score } from '../../../site/bag/bake/rules.js';

export const tileValues = page =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('#point [data-punkt]')].map(tile => [
        tile.dataset.punkt,
        tile.querySelector('dd').textContent,
      ]),
    ),
  );

export const fmt = value => value.toFixed(1).replace('.', ',');

export const equalsRules = (values, bake) => {
  const expected = score(bake);
  return ['bolle', 'smor', 'ost', 'total'].every(point => values[point] === fmt(expected[point]));
};

export const places = page =>
  page.evaluate(async () => {
    const { steder } = await import('/assets/js/places/place-data.js');
    return JSON.parse(JSON.stringify(steder));
  });
