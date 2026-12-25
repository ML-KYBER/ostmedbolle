import { isCompact } from './compact.js';
import { createLinkWriter } from './guide/deep-link.js';
import { createLegend } from './guide/legend.js';
import { createCard, createPlate } from './niches/niche-card.js';

export const createSheets = ({ wrap, canvas, niches, lift }) => {
  const writeLink = createLinkWriter();
  const card = createCard();
  const plate = createPlate({ onOpen: niche => openCard(niche, true) });
  const legend = createLegend({
    onChange: isOpen => {
      if (isOpen && isCompact()) closeCard();
      sync();
    },
  });
  let focusIndex = -1;
  let opener = null;

  const openSheet = () => {
    if (card.isOpen) return card.element;
    return legend.isOpen ? legend.element : null;
  };

  function sync() {
    const sheet = openSheet();
    document.body.dataset.ark = sheet ? 'aaben' : '';
    lift.update(focusIndex, sheet);
  }

  function openCard(niche, byKeyboard = false) {
    if (isCompact()) legend.close();
    opener = byKeyboard ? document.activeElement : null;
    card.open(niche);
    plate.show(null);
    wrap.dataset.kort = niche.slug;
    sync();
    if (byKeyboard) card.element.focus({ preventScroll: true });
  }

  function closeCard() {
    if (!card.isOpen) return;
    const hadFocus = card.element.contains(document.activeElement);
    const back = opener;
    opener = null;
    card.close();
    wrap.dataset.kort = '';
    plate.show(niches[focusIndex] ?? null);
    sync();
    if (hadFocus) (back?.isConnected ? back : canvas).focus({ preventScroll: true });
  }

  const showInCard = niche => {
    if (niche) card.open(niche);
    else closeCard();
    wrap.dataset.kort = niche?.slug ?? '';
  };

  const follow = index => {
    if (index === focusIndex) return;
    focusIndex = index;
    const niche = niches[index] ?? null;
    wrap.dataset.fokus = niche?.slug ?? '';
    writeLink(niche);
    if (card.isOpen) showInCard(niche);
    else plate.show(niche);
    sync();
  };

  const closeTop = () => {
    if (legend.isOpen) legend.close();
    else if (card.isOpen) closeCard();
  };

  const closeAll = () => {
    closeCard();
    legend.close();
  };

  return {
    card,
    plate,
    sync,
    openCard,
    closeCard,
    closeLegend: legend.close,
    closeTop,
    closeAll,
    follow,
    get focusIndex() {
      return focusIndex;
    },
  };
};
