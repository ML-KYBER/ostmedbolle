export async function fluencyProbe(context, page, route) {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const other = route === '#hjem' ? '#steder' : '#hjem';
  await page.evaluate(() => {
    window.shifts = 0;
    window.longTasks = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) window.shifts += entry.value;
    }).observe({ type: 'layout-shift', buffered: false });
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) window.longTasks.push(entry.duration);
    }).observe({ type: 'longtask', buffered: false });
  });
  const timeChange = target =>
    page.evaluate(
      hash =>
        new Promise(resolve => {
          const start = performance.now();
          const wanted = hash.replace(/^#/, '').split('/')[0];
          location.hash = hash;
          const poll = () => {
            const section = document.querySelector('#indhold > section[data-skaerm]');
            const ready =
              section &&
              section.dataset.skaerm.startsWith(wanted === 'ny' ? 'ny' : wanted) &&
              (section.querySelector('h1, h2') || section.textContent.trim());
            if (ready) requestAnimationFrame(() => resolve(performance.now() - start));
            else if (performance.now() - start > 3000) resolve(3000);
            else requestAnimationFrame(poll);
          };
          poll();
        }),
      target,
    );
  const times = [await timeChange(other), await timeChange(route)];
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    window.longTasks = [];
  });
  const field = page
    .locator(
      'main input[type="text"]:visible, main input[type="search"]:visible, main textarea:visible',
    )
    .first();
  if ((await field.count()) > 0) {
    await field.focus();
    await page.keyboard.type('Bolle med ost og kaffe', { delay: 15 });
  }
  const tasks = await page.evaluate(
    () => window.longTasks.filter(duration => duration > 50).length,
  );
  const shifts = await page.evaluate(() => window.shifts);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return { paint: Math.round(Math.max(...times)), shift: Number(shifts.toFixed(4)), task: tasks };
}
