import { addElement } from '../dom.js';
import { keyTarget, setTabStop } from '../roving.js';

const ARROW_STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
const SMALLEST_WIDTH = 280;
const RESIZE_DELAY_MS = 150;

const marksIn = host => [...host.querySelectorAll('.kurve-mark')];

const addArrowKeys = host => {
  host.addEventListener('focusin', event => {
    const mark = event.target.closest?.('.kurve-mark');
    if (mark) setTabStop(marksIn(host), mark);
  });
  host.addEventListener('keydown', event => {
    const marks = marksIn(host);
    const index = marks.indexOf(event.target.closest?.('.kurve-mark'));
    if (index < 0) return;
    const target = keyTarget(marks, index, event.key, ARROW_STEPS);
    if (!target || target === marks[index]) return;
    event.preventDefault();
    setTabStop(marks, target);
    target.focus();
  });
};

export const createFigures = (section, tooltip) => {
  const redraws = [];

  const figure = (title, caption) => {
    const fig = addElement(section, 'figure', 'kurve');
    const figcaption = addElement(fig, 'figcaption');
    addElement(figcaption, 'strong', null, title);
    addElement(figcaption, 'span', null, caption);
    const host = addElement(fig, 'div', 'kurve-flade');
    return { fig, host };
  };

  // A chart is drawn for the width it has, and drawn again when that changes.
  const register = (host, draw) => {
    addArrowKeys(host);
    const run = () => {
      host.replaceChildren();
      tooltip.hide();
      const width = Math.floor(host.clientWidth || section.clientWidth || 320);
      try {
        draw(host, Math.max(SMALLEST_WIDTH, width));
      } catch {
        host.replaceChildren();
      }
      const marks = marksIn(host);
      if (marks.length) setTabStop(marks, marks[0]);
    };
    redraws.push(run);
    run();
    return run;
  };

  const redrawOnResize = () => {
    let timer = 0;
    let lastWidth = section.clientWidth;
    window.addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (section.clientWidth === lastWidth) return;
        lastWidth = section.clientWidth;
        redraws.forEach(run => run());
      }, RESIZE_DELAY_MS);
    });
  };

  return { figure, register, redrawOnResize, tooltip };
};
