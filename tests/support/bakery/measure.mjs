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
