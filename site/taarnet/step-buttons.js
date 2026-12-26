import { byId } from '../assets/js/core/elements.js';

export const createStepButtons = ({ stage, walker, layout, still }) => {
  const down = byId('trin-ned');
  const up = byId('trin-op');
  const toTop = byId('til-toppen');
  const isAtTop = slot => slot >= layout.topSlot - 0.5;

  const stepOnClick = (button, count) =>
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') !== 'true') walker.stepBy(count);
    });

  stepOnClick(down, -1);
  stepOnClick(up, 1);
  toTop.addEventListener('click', () =>
    walker.goTo(isAtTop(stage.progress) ? 0 : layout.topSlot, { instant: still }),
  );

  return slot => {
    down.setAttribute('aria-disabled', String(slot < 0.5));
    up.setAttribute('aria-disabled', String(slot > layout.topSlot - 0.5));
    toTop.textContent = isAtTop(slot) ? 'Gå ned' : 'Til toppen';
  };
};
