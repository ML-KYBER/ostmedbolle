import { check } from './common.mjs';

/** The film before the first trip: each island on the chart grows where it lies. */
export const islandsPopUp = async page => {
  const drift = await page.evaluate(async () => {
    const frame = () => new Promise(requestAnimationFrame);
    const middles = film => {
      const paper = film.querySelector('.film-ark').getBoundingClientRect();
      return [...film.querySelectorAll('.film-oe, .film-seks')].map(isle => {
        const box = isle.getBoundingClientRect();
        return [box.x + box.width / 2 - paper.x, box.y + box.height / 2 - paper.y];
      });
    };
    while (!document.querySelector('.film-kort.oeer')) await frame();
    const film = document.querySelector('.film-kort.oeer');
    const seen = [];
    const end = performance.now() + 900;
    while (performance.now() < end) {
      seen.push(middles(film));
      await frame();
    }
    const last = seen.at(-1);
    const away = seen.flatMap(row =>
      row.map(([x, y], i) => Math.hypot(x - last[i][0], y - last[i][1])),
    );
    return { islands: last.length, away: Math.max(...away) };
  });
  check(
    'film: the islands pop up where they lie',
    drift.islands === 6 && drift.away < 3,
    JSON.stringify(drift),
  );
};
