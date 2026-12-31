/** Reads where the privacy sheet and the town behind it stand, and follows the sheet as it moves. */

export const snapshot = page =>
  page.evaluate(() => {
    const sheet = document.querySelector('#privat');
    const main = document.querySelector('main');
    const footer = document.querySelector('footer');
    const logo = document.querySelector('main > .logo');
    const logoBox = logo.getBoundingClientRect();
    const box = sheet.getBoundingClientRect();
    const style = el => getComputedStyle(el);
    return {
      hidden: sheet.hidden,
      top: box.top,
      bottom: box.bottom,
      left: box.left,
      width: box.width,
      vh: innerHeight,
      vw: innerWidth,
      sheetTransform: style(sheet).transform,
      sheetTranslate: style(sheet).translate,
      mainScale: style(main).scale,
      mainTransform: style(main).transform,
      mainFilter: style(main).filter,
      footerScale: style(footer).scale,
      footerFilter: style(footer).filter,
      logo: {
        cx: logoBox.left + logoBox.width / 2,
        cy: logoBox.top + logoBox.height / 2,
        w: logoBox.width,
        k: logo.style.getPropertyValue('--k'),
        up: logo.style.getPropertyValue('--up'),
        offsetTop: logo.offsetTop,
        offsetLeft: logo.offsetLeft,
      },
      scrollY,
      cls: document.documentElement.className,
      active: document.activeElement?.className || document.activeElement?.tagName,
      activeIsPol: !!document.activeElement?.classList.contains('pol'),
      inert: [main.inert, footer.inert],
      role: sheet.getAttribute('role'),
    };
  });

/** Waits until the sheet has stopped moving, however long the computer takes over it. */
export const standing = page =>
  page.evaluate(() => {
    const moves = document.querySelector('#privat').getAnimations();
    return Promise.allSettled(moves.map(({ finished }) => finished)).then(() => {});
  });

const watchSheet = page =>
  page.evaluate(() => {
    const sheet = document.querySelector('#privat');
    window.__grid = [];
    window.__stopWatch = false;
    const loop = () => {
      const animation = sheet.getAnimations().find(item => item.effect?.target === sheet);
      if (animation && animation.currentTime != null)
        window.__grid.push({
          ct: Number(animation.currentTime),
          top: sheet.getBoundingClientRect().top,
        });
      if (!window.__stopWatch) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });

// The frames come when the computer has time, so the path is read off at every 40 ms of the animation.
const readGrid = async (page, length, rest, start) => {
  const frames = await page.evaluate(() => {
    window.__stopWatch = true;
    return window.__grid;
  });
  if (frames.length && frames[0].ct > 1) frames.unshift({ ct: 0, top: start });
  const at = time => {
    if (!frames.length) return rest;
    if (time <= frames[0].ct) return frames[0].top;
    for (let i = 1; i < frames.length; i++)
      if (time <= frames[i].ct) {
        const a = frames[i - 1];
        const b = frames[i];
        const share = (time - a.ct) / Math.max(1e-6, b.ct - a.ct);
        return a.top + (b.top - a.top) * share;
      }
    return rest;
  };
  const path = [];
  for (let t = 0; t <= length; t += 40) path.push({ t, top: at(t) });
  return path;
};

const TRIGGERS = {
  open: () => document.querySelector('.mini .pol').click(),
  escape: () => dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
  button: () => document.querySelector('.privat .retur').click(),
};

/** Opens or closes the sheet and says where its top was, 40 ms apart. `beside` clicks next to it. */
export const sheetPath = async (page, trigger, length, rest, start) => {
  await watchSheet(page);
  if (trigger === 'beside') await page.mouse.click(40, 450);
  else await page.evaluate(TRIGGERS[trigger]);
  await page.waitForTimeout(Math.max(1000, length + 400));
  return readGrid(page, length, rest, start);
};

/** Clicks and collects every state, 30 ms apart, in which the sheet or the town was moved or scaled. */
export const movementAfter = (page, button, duration) =>
  page.evaluate(
    ({ button, duration }) =>
      new Promise(resolve => {
        const [sheet, main, footer] = ['#privat', 'main', 'footer'].map(selector =>
          document.querySelector(selector),
        );
        const flat = value => value === 'none' || value === '0px' || value === '0px 0px';
        const full = value => value === 'none' || value === '1';
        const moved = [];
        const timer = setInterval(() => {
          const s = getComputedStyle(sheet);
          const m = getComputedStyle(main);
          const still =
            [s.transform, s.translate, m.transform, m.translate].every(flat) &&
            full(m.scale) &&
            full(getComputedStyle(footer).scale) &&
            m.filter === 'none';
          if (!still) moved.push([s.transform, s.translate, m.transform, m.scale, m.filter]);
        }, 30);
        document.querySelector(button).click();
        setTimeout(() => {
          clearInterval(timer);
          resolve(moved);
        }, duration);
      }),
    { button, duration },
  );
