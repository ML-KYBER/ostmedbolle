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

export const places = page =>
  page.evaluate(async () => {
    const { steder } = await import('/assets/js/places/place-data.js');
    return JSON.parse(JSON.stringify(steder));
  });
