/** The texts that leave one word alone on their last line. */
export const lonelyLastWords = (page, selector) =>
  page.evaluate(sel => {
    const bad = [];
    for (const node of document.querySelectorAll(sel)) {
      if (node.getClientRects().length === 0) continue;
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT),
        lines = new Map();
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        for (const word of text.data.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(text, word.index);
          range.setEnd(text, word.index + word[0].length);
          const rect = range.getClientRects()[0];
          if (!rect) continue;
          const key = Math.round(rect.top / 6);
          lines.set(key, (lines.get(key) ?? 0) + 1);
        }
      }
      const counts = [...lines.entries()].sort((a, b) => a[0] - b[0]).map(entry => entry[1]);
      if (counts.length > 1 && counts.at(-1) === 1) bad.push(node.textContent.trim().slice(0, 40));
    }
    return bad;
  }, selector);
