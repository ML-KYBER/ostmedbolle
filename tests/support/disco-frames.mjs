// What the scene test measures in the pictures. The first three run inside the page.

/** How far the dark words of a box stand out from their ground. */
export const contrastIn = (image, box) => {
  const linear = value => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  };
  const tone = [];
  for (let y = box[1] | 0; y < box[3]; y++)
    for (let x = box[0] | 0; x < box[2]; x++) {
      const i = (y * image.width + x) * 4;
      tone.push(
        0.2126 * linear(image.data[i]) +
          0.7152 * linear(image.data[i + 1]) +
          0.0722 * linear(image.data[i + 2]),
      );
    }
  tone.sort((a, b) => a - b);
  return (
    (tone[Math.floor(tone.length * 0.5)] + 0.05) / (tone[Math.floor(tone.length * 0.015)] + 0.05)
  );
};

/** The light of the whole picture and of twenty parts of it. */
export const cells = image => {
  const linear = value => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  };
  const columns = 4;
  const rows = 5;
  const edge = (i, count, length) => Math.floor((i * length) / count);
  const lightOf = (row, column) => {
    let sum = 0;
    let n = 0;
    const bottom = edge(row + 1, rows, image.height);
    const right = edge(column + 1, columns, image.width);
    for (let y = edge(row, rows, image.height); y < bottom; y += 3)
      for (let x = edge(column, columns, image.width); x < right; x += 3) {
        const i = (y * image.width + x) * 4;
        sum +=
          0.2126 * linear(image.data[i]) +
          0.7152 * linear(image.data[i + 1]) +
          0.0722 * linear(image.data[i + 2]);
        n++;
      }
    return sum / n;
  };
  const out = [];
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) out.push(lightOf(row, column));
  return [out.reduce((a, b) => a + b, 0) / out.length, ...out];
};

/** The most changes of at least `least` that fall within one second. */
export const turnsPerSecond = (series, step, least) => {
  const turns = [];
  let extreme = series[0];
  let direction = 0;
  series.forEach((value, i) => {
    if (direction >= 0 && value > extreme) extreme = value;
    else if (direction <= 0 && value < extreme) extreme = value;
    if (Math.abs(value - extreme) >= least) {
      direction = Math.sign(value - extreme);
      extreme = value;
      turns.push(i * step);
    }
  });
  return Math.max(0, ...turns.map(from => turns.filter(t => t >= from && t < from + 1).length));
};

/** Stops the page's own clock: `__frem(ms)` then moves frames and animations on by hand. */
export const freezeClock = page =>
  page.evaluate(() => {
    const queue = new Map();
    const seen = new Map();
    const drop = cancelAnimationFrame.bind(window);
    let id = 1e6;
    let now = performance.now();
    performance.now = () => now;
    window.requestAnimationFrame = work => (queue.set(++id, work), id);
    window.cancelAnimationFrame = n => void (queue.delete(n) || drop(n));
    const move = (animation, ms) => {
      let at = seen.get(animation);
      if (at === undefined) {
        const own = animation.effect.getTiming().duration === 10000;
        at = own ? now - animation.startTime : +animation.currentTime || 0;
        animation.pause();
      } else at += ms;
      seen.set(animation, at);
      if (at < animation.effect.getComputedTiming().endTime) animation.currentTime = at;
      else {
        animation.finish();
        seen.delete(animation);
      }
    };
    window.__frem = ms => {
      now += ms;
      const work = [...queue.values()];
      queue.clear();
      for (const step of work) step(now);
      for (const animation of document.getAnimations()) move(animation, ms);
    };
  });

/** The ball, found as the widest solid run of pixels on its canvas. */
export const ballOf = page =>
  page.evaluate(() => {
    const canvas = document.querySelector('.disko-top');
    const ratio = canvas.width / canvas.clientWidth;
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const widestIn = y => {
      let run = 0;
      let best = 0;
      let end = 0;
      for (let x = 0; x < canvas.width; x++) {
        if (data[(y * canvas.width + x) * 4 + 3] <= 200) run = 0;
        else if (++run > best) {
          best = run;
          end = x;
        }
      }
      return [best / ratio, end / ratio, y / ratio];
    };
    let wide = widestIn(0);
    for (let y = 2; y < canvas.height; y += 2) {
      const row = widestIn(y);
      if (row[0] > wide[0]) wide = row;
    }
    return { radius: wide[0] / 2, x: wide[1] - wide[0] / 2, y: wide[2] };
  });

/** The boxes on the screen that the ball and the lights are measured against. */
export const boxesOf = page =>
  page.evaluate(() => {
    const box = element => {
      const b = element.getBoundingClientRect();
      return [b.left, b.top, b.right, b.bottom];
    };
    const onScreen = selector =>
      [...document.querySelectorAll(selector)]
        .map(box)
        .filter(b => b[0] >= 0 && b[2] <= innerWidth);
    return {
      width: innerWidth,
      height: innerHeight,
      logo: box(document.querySelector('.logo')),
      chip: box(document.querySelector('.by-chip')),
      walker: box(document.querySelector('.bollenaut')),
      ground: box(document.querySelector('.gade-jord')),
      house: box(document.querySelector('.h-tek')),
      signs: onScreen('.gade .hus > b'),
      tags: onScreen('.gade .hus > span'),
    };
  });
