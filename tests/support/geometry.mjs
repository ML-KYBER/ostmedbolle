export const rectOf = (page, selector) =>
  page.evaluate(sel => {
    const node = document.querySelector(sel);
    if (!node) return null;
    const box = node.getBoundingClientRect();
    return {
      left: box.left,
      right: box.right,
      top: box.top,
      bottom: box.bottom,
      width: box.width,
      height: box.height,
    };
  }, selector);

/** Whether two boxes share more than a pixel. */
export const overlaps = (a, b) =>
  a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;

export const insideView = (box, size) =>
  box &&
  box.left >= -0.5 &&
  box.top >= -0.5 &&
  box.right <= size.width + 0.5 &&
  box.bottom <= size.height + 0.5;
