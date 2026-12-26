const linesOf = (page, selector) =>
  page.evaluate(sel => {
    const shown = node => {
      const box = node.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(node).visibility !== 'hidden';
    };
    return [...document.querySelectorAll(sel)].filter(shown).map(node => {
      const words = [],
        walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        let at = 0;
        for (const word of text.textContent.split(/(\s+)/)) {
          if (word.trim()) {
            const range = document.createRange();
            range.setStart(text, at);
            range.setEnd(text, at + word.length);
            const box = range.getClientRects()[0];
            if (box) words.push(box.top);
          }
          at += word.length;
        }
      }
      words.sort((a, b) => a - b);
      const lines = [];
      for (const top of words) {
        if (lines.length && top - lines[lines.length - 1].top < 8) lines[lines.length - 1].count++;
        else lines.push({ top, count: 1 });
      }
      return { text: node.textContent.trim().slice(0, 40), lines: lines.map(line => line.count) };
    });
  }, selector);

export const orphans = async (page, selector) =>
  (await linesOf(page, selector))
    .filter(item => item.lines.length > 1 && item.lines.some(count => count < 2))
    .map(item => `${item.text} ${JSON.stringify(item.lines)}`);

export const smallTargets = (page, minimum = 43.5) =>
  page.evaluate(min => {
    const skip = '#alle, .usynlig, #consent, [data-samtykke-kort], .sm-kort a';
    return [...document.querySelectorAll('button, a[href], input, [role="button"], [tabindex="0"]')]
      .filter(node => !node.closest(skip))
      .filter(node => {
        const box = node.getBoundingClientRect(),
          style = getComputedStyle(node);
        return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && !node.inert;
      })
      .filter(node => {
        const box = node.getBoundingClientRect();
        return Math.min(box.width, box.height) < min;
      })
      .map(node => {
        const box = node.getBoundingClientRect();
        return `${node.tagName}#${node.id}.${node.className} ${Math.round(box.width)}x${Math.round(box.height)}`;
      });
  }, minimum);
