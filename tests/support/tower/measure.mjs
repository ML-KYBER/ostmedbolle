import { wordsPerLine } from '../last-line.mjs';

/** The texts with a line of one word, wherever that line stands. */
export const loneWords = async (page, selector) =>
  (await wordsPerLine(page, selector))
    .filter(({ lines }) => lines.length > 1 && lines.includes(1))
    .map(({ text, lines }) => `${text} ${JSON.stringify(lines)}`);

export const smallTargets = (page, minimum = 43.5) =>
  page.evaluate(min => {
    const skip = '#alle, .usynlig, #consent, [data-samtykke-kort], .sm-kort a';
    return [...document.querySelectorAll('button, a[href], input, [role="button"], [tabindex="0"]')]
      .filter(node => !node.closest(skip))
      .filter(node => {
        const box = node.getBoundingClientRect();
        const style = getComputedStyle(node);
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
