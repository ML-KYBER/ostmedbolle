import { keyTarget, setTabStop } from '../roving.js';

const ROW_STEPS = { ArrowDown: 1, ArrowUp: -1 };

// The whole table is one stop in the tab order, and a row can be clicked anywhere.
export const createRowKeys = body => {
  let tabStop = null;
  const rowLinks = () => [...body.querySelectorAll('.raekke-link')];

  body.addEventListener('focusin', event => {
    const link = event.target.closest('.raekke-link');
    if (!link) return;
    tabStop = link;
    setTabStop(rowLinks(), link);
  });
  body.addEventListener('keydown', event => {
    const links = rowLinks();
    const index = links.indexOf(event.target.closest('.raekke-link'));
    if (index < 0) return;
    const target = keyTarget(links, index, event.key, ROW_STEPS);
    if (!target || target === links[index]) return;
    event.preventDefault();
    target.focus();
  });
  body.addEventListener('click', event => {
    if (event.target.closest('a') || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (getSelection().toString()) return;
    event.target.closest('tr')?.querySelector('.raekke-link')?.click();
  });

  return () => {
    const links = rowLinks();
    tabStop = links.includes(tabStop) ? tabStop : (links[0] ?? null);
    setTabStop(links, tabStop);
  };
};
