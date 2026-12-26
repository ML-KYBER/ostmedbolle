import { openVisitor } from '../visitor.mjs';

const watchPace = () => {
  window.__long = [];
  window.__shift = 0;
  try {
    new PerformanceObserver(list =>
      list.getEntries().forEach(e => window.__long.push([e.startTime, e.duration])),
    ).observe({ type: 'longtask', buffered: true });
    new PerformanceObserver(list =>
      list.getEntries().forEach(e => {
        if (!e.hadRecentInput) window.__shift += e.value;
      }),
    ).observe({ type: 'layout-shift', buffered: true });
  } catch {}
};

export const openIndex = async (browser, address, { width, height, dark, reduced }) => {
  const device = {
    viewport: { width, height },
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  };
  const visitor = await openVisitor(browser, address, { device, dark });
  await visitor.context.addInitScript(watchPace);
  return visitor;
};

export const settled = page =>
  page.waitForFunction(
    () =>
      document.querySelector('#tid-tal')?.textContent && !document.querySelector('main .venter'),
    null,
    { timeout: 30000 },
  );

export const loneWordsIn = page =>
  page.evaluate(() => {
    const found = [];
    const blocks = document.querySelectorAll(
      'main h1, main h2, main h3, main p, main .kilder li, main .forklaring li, main button, main summary, main .omr-rad div b, main .bj > span, main .femmere b, main .femmere small, main .omr-rad small',
    );
    for (const block of blocks) {
      if (!block.getClientRects().length || block.closest('svg, .kun-laest')) continue;
      const lines = new Map();
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.parentElement.closest('math, .kun-laest, svg')) continue;
        for (const match of node.data.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          const rect = range.getClientRects()[0];
          if (!rect) continue;
          const line = Math.round((rect.top + rect.height / 2) / 8);
          const key = [...lines.keys()].find(k => Math.abs(k - line) <= 1) ?? line;
          lines.set(key, [...(lines.get(key) ?? []), match[0]]);
        }
      }
      const words = [...lines.values()];
      if (words.length > 1 && words.some(w => w.length === 1 && !/^[\W\d]+$/.test(w[0])))
        found.push(`${block.tagName}#${block.id}: ${words.map(w => w.join(' ')).join(' | ')}`);
    }
    return found;
  });

export const sidewaysIn = page =>
  page.evaluate(() => {
    const out = [];
    if (document.documentElement.scrollWidth > innerWidth + 1)
      out.push(`page ${document.documentElement.scrollWidth}`);
    for (const e of document.querySelectorAll('main *')) {
      const x = getComputedStyle(e).overflowX;
      if (
        (x === 'auto' || x === 'scroll') &&
        e.scrollWidth > e.clientWidth + 1 &&
        !e.matches('.formel-boks, .rul, .omr-rul')
      )
        out.push(`${e.tagName}.${e.className}`);
    }
    return out;
  });
