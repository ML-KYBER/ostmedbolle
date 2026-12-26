export const orphans = (page, selector) =>
  page.evaluate(sel => {
    const found = [];
    for (const node of document.querySelectorAll(sel)) {
      const box = node.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const lines = new Map();
      let words = 0;
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        const regex = /\S+/g;
        for (let m = regex.exec(text.data); m; m = regex.exec(text.data)) {
          const range = document.createRange();
          range.setStart(text, m.index);
          range.setEnd(text, m.index + m[0].length);
          const rect = range.getClientRects()[0];
          if (!rect) continue;
          const key = Math.round(rect.top / 4);
          lines.set(key, (lines.get(key) || 0) + 1);
          words++;
        }
      }
      if (words < 3 || lines.size < 2) continue;
      const last = [...lines.entries()].sort((a, b) => a[0] - b[0]).pop();
      if (last[1] === 1) found.push(node.textContent.trim().slice(0, 50));
    }
    return found;
  }, selector);

export const smallTargets = (page, selector) =>
  page.evaluate(sel => {
    const found = [];
    for (const node of document.querySelectorAll(sel)) {
      const box = node.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const style = getComputedStyle(node);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      if (box.top > innerHeight && !node.closest('.efter, .fod')) continue;
      if (Math.min(box.width, box.height) < 43.5)
        found.push(
          `${node.id || node.className || node.tagName} ${Math.round(box.width)}x${Math.round(box.height)}`,
        );
    }
    return found;
  }, selector);
