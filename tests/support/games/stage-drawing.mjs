import { contrast, luminance, over } from '../colors.mjs';

/** How many painted pixels, sampled every third, lie outside the drawing stage. */
export const outsideInk = page =>
  page.evaluate(() =>
    import('/assets/js/games/stage.js').then(({ stage }) => {
      const canvas = document.querySelector('.rain');
      const ratio = canvas.width / innerWidth;
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      const x0 = Math.floor((stage.x - 1) * ratio);
      const y0 = Math.floor((stage.y - 1) * ratio);
      const x1 = Math.ceil((stage.x + stage.width * stage.scale + 1) * ratio);
      const y1 = Math.ceil((stage.y + stage.height * stage.scale + 1) * ratio);
      let count = 0;
      for (let y = 0; y < canvas.height; y += 3)
        for (let x = 0; x < canvas.width; x += 3) {
          if (x >= x0 && x <= x1 && y >= y0 && y <= y1) continue;
          if (data[(y * canvas.width + x) * 4 + 3] > 8) count++;
        }
      return count;
    }),
  );

const piecesOn = (id, board) =>
  id === 'slange'
    ? { snake: '#D9A066', cheese: '#FFD54A', gold: '#FFB43F', line: board.line }
    : {
        bricks: '#FFD54A',
        strong: '#FFB43F',
        hard: board.hard,
        ball: '#D9A066',
        prompt: board.prompt,
        plate: '#FFF9EE',
      };

const paintedBoard = (page, id) =>
  page.evaluate(
    game =>
      Promise.all([import('/assets/js/games/stage.js'), import('/assets/js/front/state.js')]).then(
        ([{ stage }]) => {
          const canvas = document.querySelector('.rain');
          const ratio = canvas.width / innerWidth;
          const x = stage.x + 100 * stage.scale;
          const y = stage.y + stage.height * stage.scale * (game === 'slange' ? 0.9 : 0.7);
          const d = canvas
            .getContext('2d')
            .getImageData(Math.round(x * ratio), Math.round(y * ratio), 1, 1).data;
          return `rgb(${d[0]},${d[1]},${d[2]})`;
        },
      ),
    id,
  );

/** The board of Bolleslangen and Brud bollen is light by day, dark by night, and its pieces show. */
export const checkBoard = async (check, page, id, label, dark) => {
  const colors = await page.evaluate(() =>
    import('/assets/js/games/colors.js').then(m => ({
      board: m.boardColors(),
      scene: m.sceneColors(),
    })),
  );
  const { board } = colors.board;
  const time = dark ? 'night' : 'day';
  check(`${label}: ${time} board`, dark ? luminance(board) < 0.06 : luminance(board) > 0.8, board);
  if (dark)
    for (const [name, color] of Object.entries(piecesOn(id, colors.board)))
      check(
        `${label}: ${name} stands out on the night board`,
        contrast(color, board) >= 3,
        `${color} on ${board}: ${contrast(color, board).toFixed(2)}`,
      );
  else check(`${label}: ink outlines stand out on the day board`, contrast('#2B1D14', board) >= 7);
  if (id === 'slange') {
    const behind = colors.board.rockGlow ? over(colors.board.rockGlow, board) : board;
    check(
      `${label}: burnt buns stand out`,
      contrast('#3B2A20', behind) >= 3,
      contrast('#3B2A20', behind).toFixed(2),
    );
  }
  const pixel = await paintedBoard(page, id);
  check(
    `${label}: the drawn board matches the ${time} colour`,
    contrast(pixel, board) < 1.35,
    `${pixel} vs ${board}`,
  );
};

export const checkFrameTimes = async (check, page, label) => {
  const result = await page.evaluate(
    () =>
      new Promise(resolve => {
        const times = [];
        let last = 0;
        const tick = t => {
          if (last) times.push(t - last);
          last = t;
          if (times.length < 90) requestAnimationFrame(tick);
          else {
            times.sort((a, b) => a - b);
            import('/assets/js/games/scenery.js').then(m => {
              const start = performance.now();
              for (let i = 0; i < 60; i++) m.drawScenery('bakery');
              const blit = (performance.now() - start) / 60;
              resolve({ median: times[45], p90: times[81], blit });
            });
          }
        };
        requestAnimationFrame(tick);
      }),
  );
  check(
    `${label}: frame time with the scene on`,
    result.median < 20 && result.p90 < 34,
    `median ${result.median.toFixed(1)} ms, p90 ${result.p90.toFixed(1)} ms`,
  );
  check(`${label}: the scene is one cheap blit`, result.blit < 2, `${result.blit.toFixed(2)} ms`);
};

/** The three lives of Fang bollen, whole and lost. */
export const checkLives = async (check, page, label) => {
  const lives = await page.evaluate(() => {
    const band = getComputedStyle(document.querySelector('.kasino-ramme')).backgroundColor;
    return [...document.querySelectorAll('.lives i')].map(element => {
      const style = getComputedStyle(element);
      return {
        band,
        border: style.borderTopColor,
        plate: style.backgroundColor,
        lost: element.classList.contains('lost'),
        line: style.borderTopStyle,
      };
    });
  });
  const live = lives.filter(life => !life.lost);
  check(`${label}: three lives at the start`, live.length === 3);
  check(
    `${label}: each life has an ink ring on the band`,
    live.every(life => contrast(life.border, life.band) >= 3 && life.line === 'solid'),
    live[0] && `${live[0].border} on ${live[0].band}`,
  );
  check(
    `${label}: each life sits on a cream plate`,
    live.every(life => contrast(life.plate, '#FFF9EE') < 1.05),
  );
};

export const checkLostLife = async (check, page, label) => {
  await page.evaluate(() => import('/assets/js/games/hud.js').then(m => m.setLives(2)));
  await page.waitForTimeout(450);
  const lost = await page.evaluate(() => {
    const element = document.querySelector('.lives i.lost');
    const style = element && getComputedStyle(element);
    return (
      style && { opacity: +style.opacity, line: style.borderTopStyle, plate: style.backgroundColor }
    );
  });
  check(
    `${label}: a lost life looks clearly different`,
    !!lost && lost.opacity <= 0.6 && lost.line === 'dashed' && lost.plate === 'rgba(0, 0, 0, 0)',
    JSON.stringify(lost),
  );
  await page.evaluate(() => import('/assets/js/games/hud.js').then(m => m.setLives(3)));
};
