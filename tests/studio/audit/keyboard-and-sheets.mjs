export async function keyboardProbe(page) {
  const focusable = await page.evaluate(() => {
    const shown = el => {
      const style = getComputedStyle(el);
      return (
        style.display !== 'none' && style.visibility !== 'hidden' && el.getClientRects().length > 0
      );
    };
    window.tabbable = [
      ...document.querySelectorAll(
        'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"])',
      ),
    ].filter(el => shown(el) && !el.disabled && !el.closest('[inert]'));
    document.activeElement?.blur();
    window.scrollTo(0, 0);
    return window.tabbable.length;
  });
  const trail = [];
  const describe = () =>
    page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const rect = el.getBoundingClientRect();
      const hit = document.elementFromPoint(
        Math.min(Math.max(rect.left + rect.width / 2, 0), innerWidth - 1),
        Math.min(Math.max(rect.top + rect.height / 2, 0), innerHeight - 1),
      );
      const seen =
        rect.top >= -1 &&
        rect.bottom <= innerHeight + 1 &&
        hit !== null &&
        (hit === el || el.contains(hit) || hit.contains(el));
      const first = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
      const placeOnPage = () => {
        let fixed = false;
        for (let node = el; node && !fixed; node = node.parentElement) {
          fixed = getComputedStyle(node).position === 'fixed';
        }
        let dx = fixed ? 0 : window.scrollX;
        let dy = fixed ? 0 : window.scrollY;
        let scroller = null;
        for (let node = el.parentElement; node; node = node.parentElement) {
          if (node === document.documentElement || node === document.body) continue;
          dx += node.scrollLeft;
          dy += node.scrollTop;
          const style = getComputedStyle(node);
          if (!scroller && /auto|scroll/.test(style.overflowX + style.overflowY)) scroller = node;
        }
        return { fixed, dx, dy, scroller };
      };
      const { fixed, dx, dy, scroller } = placeOnPage();
      window.scrollers ??= [];
      if (scroller && !window.scrollers.includes(scroller)) window.scrollers.push(scroller);
      const unscrolled = fixed ? 'fixed' : 'page';
      const box = scroller ? window.scrollers.indexOf(scroller) : unscrolled;
      const region = el.closest(
        '.side, #indhold, .faner, #handling, #login, [role="dialog"], dialog',
      );
      return {
        index: window.tabbable.indexOf(el),
        box,
        left: rect.left + dx,
        right: rect.right + dx,
        top: rect.top + dy,
        view: { left: rect.left, right: rect.right, top: rect.top },
        region: region ? region.id || String(region.className).split(' ')[0] || region.tagName : '',
        seen,
        name: `${el.tagName.toLowerCase()}${first ? `.${first}` : ''} "${(el.textContent || '').trim().slice(0, 14)}"`,
      };
    });
  await page.evaluate(() => window.tabbable[0]?.focus());
  for (let press = 0; press < Math.min(focusable + 4, 200); press += 1) {
    const now = await describe();
    if (press > 0) {
      if (!now) {
        await page.keyboard.press('Tab');
        continue;
      }
      if (trail.length && trail[0].index === now.index) break;
    }
    if (now) trail.push(now);
    await page.keyboard.press('Tab');
  }
  const visited = new Set(trail.map(step => step.index));
  const result = { focus: [], order: [] };
  const missing = await page.evaluate(
    visitedList =>
      window.tabbable
        .map((el, index) =>
          visitedList.includes(index)
            ? null
            : `${el.tagName.toLowerCase()}.${typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : ''} "${(el.textContent || '').trim().slice(0, 14)}"`,
        )
        .filter(Boolean),
    [...visited],
  );
  for (const name of missing) result.focus.push(`not reached ${name}`);
  for (const step of trail)
    if (!step.seen) result.focus.push(`not visible when focused ${step.name}`);
  for (let i = 1; i < trail.length; i += 1) {
    const same = trail[i - 1].box === trail[i].box;
    const previous = same ? trail[i - 1] : { ...trail[i - 1], ...trail[i - 1].view };
    const step = same ? trail[i] : { ...trail[i], ...trail[i].view };
    if (previous.region !== step.region) continue;
    const sameRow = Math.abs(step.top - previous.top) <= 8;
    const above = step.top < previous.top - 8;
    const newColumn = step.left >= previous.right - 4 || step.left >= previous.left + 40;
    if ((sameRow && step.left < previous.left - 4) || (above && !newColumn))
      result.order.push(`${previous.name} then ${step.name}`);
  }
  return result;
}

function openSheets() {
  window.sheetsOpen = () =>
    document.querySelector('dialog:modal') !== null ||
    [
      ...document.querySelectorAll('[role="dialog"]:not(dialog), [role="alertdialog"]:not(dialog)'),
    ].some(node => node.checkVisibility());
  return window.sheetsOpen();
}

export async function sheetProbe(page) {
  const problems = [];
  const count = await page.locator('[aria-haspopup="dialog"]:visible').count();
  for (let index = 0; index < Math.min(count, 6); index += 1) {
    const trigger = page.locator('[aria-haspopup="dialog"]:visible').nth(index);
    await trigger.click({ timeout: 2000 }).catch(() => null);
    const opened = await page.waitForFunction(openSheets, null, { timeout: 1500 }).then(
      () => true,
      () => false,
    );
    if (!opened) continue;
    await page.keyboard.press('Escape');
    const closed = await page
      .waitForFunction(() => !(window.sheetsOpen?.() ?? true), null, { timeout: 1000 })
      .then(
        () => true,
        () => false,
      );
    if (!closed) problems.push(`Escape did not close the sheet from trigger ${index}`);
  }
  return problems;
}

export async function keyboardUpProbe(page, size) {
  const field = page
    .locator(
      'main input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):visible, main textarea:visible',
    )
    .first();
  if ((await field.count()) === 0) return [];
  const problems = [];
  await page.setViewportSize({ width: size[0], height: Math.round(size[1] * 0.55) });
  await field.focus();
  await page.waitForTimeout(120);
  const view = await page.evaluate(() => {
    const rect = document.activeElement.getBoundingClientRect();
    const bar = document.querySelector('#handling:not([hidden])');
    const button = bar ? bar.querySelector('.btn, button') : null;
    const buttonRect = button ? button.getBoundingClientRect() : null;
    return {
      top: rect.top,
      bottom: rect.bottom,
      height: innerHeight,
      button: buttonRect ? { top: buttonRect.top, bottom: buttonRect.bottom } : null,
    };
  });
  if (view.top < 0 || view.bottom > view.height)
    problems.push(
      `focused field ${Math.round(view.top)}..${Math.round(view.bottom)} outside ${view.height}`,
    );
  if (view.button && (view.button.top < 0 || view.button.bottom > view.height + 1))
    problems.push(
      `main button ${Math.round(view.button.top)}..${Math.round(view.button.bottom)} hidden`,
    );
  await page.setViewportSize({ width: size[0], height: size[1] });
  return problems;
}
