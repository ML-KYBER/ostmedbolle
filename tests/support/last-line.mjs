/** Every text that is shown, with the number of words on each of its lines. */
export const wordsPerLine = (page, selector) =>
  page.evaluate(sel => {
    const linesOf = node => {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const lines = [];
      let line = -Infinity;
      while (walker.nextNode())
        for (const { 0: word, index } of walker.currentNode.data.matchAll(/\S+/g)) {
          range.setStart(walker.currentNode, index);
          range.setEnd(walker.currentNode, index + word.length);
          const [rect] = range.getClientRects();
          if (!rect) continue;
          if (Math.abs(rect.top - line) > 7) lines.push(0);
          lines[lines.length - 1]++;
          line = rect.top;
        }
      return lines;
    };
    return [...document.querySelectorAll(sel)]
      .filter(node => node.checkVisibility({ visibilityProperty: true }))
      .map(node => ({ text: node.textContent.trim().slice(0, 40), lines: linesOf(node) }));
  }, selector);

/** The texts that leave one word alone on their last line. */
export const lonelyLastWords = async (page, selector) =>
  (await wordsPerLine(page, selector))
    .filter(({ lines }) => lines.length > 1 && lines.at(-1) === 1)
    .map(({ text }) => text);
