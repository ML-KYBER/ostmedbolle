import { longDate, priceText } from '../../assets/js/core/text.js';
import { byId } from '../../assets/js/core/elements.js';
import { cheeseText, gradeText } from '../guide/page-text.js';

export const createCard = () => {
  const card = byId('sted');
  const earlier = byId('k-tidligere');
  const review = byId('k-anmeldelse');
  let current = null;

  const fill = niche => {
    byId('k-navn').textContent = niche.name;
    byId('k-navn').dataset.lang = String(niche.name.length > 18);
    byId('k-by').textContent = niche.area;
    byId('k-lukket').hidden = !niche.closed;
    byId('k-score').textContent = `BMO-score ${gradeText(niche.total)}`;
    byId('k-bolle').textContent = gradeText(niche.bun);
    byId('k-smor').textContent = gradeText(niche.butter);
    byId('k-ostkarakter').textContent = gradeText(niche.cheese);
    byId('k-ost').textContent = cheeseText(niche);
    byId('k-pris').textContent = priceText(niche.price);
    byId('k-dato').textContent = longDate(niche.date);
    earlier.replaceChildren(
      ...niche.earlier.map(visit => {
        const item = document.createElement('li');
        item.textContent = `Tidligere besøg: ${gradeText(visit.total)} den ${longDate(visit.date)}`;
        return item;
      }),
    );
    earlier.hidden = niche.earlier.length === 0;
    byId('k-kort').href = `/kort/#${niche.slug}`;
    byId('k-galakse').href = `/galaksen/#${niche.slug}`;
    review.hidden = !niche.link;
    if (niche.link) review.href = niche.link;
    card.scrollTop = 0;
  };

  return {
    element: card,
    get niche() {
      return current;
    },
    get isOpen() {
      return !card.hidden;
    },
    open: niche => {
      current = niche;
      fill(niche);
      card.hidden = false;
    },
    close: () => {
      current = null;
      card.hidden = true;
    },
  };
};

export const createPlate = ({ onOpen }) => {
  const plate = byId('plade');
  let shown = null;
  plate.addEventListener('click', () => shown && onOpen(shown));
  return {
    show: niche => {
      shown = niche;
      plate.hidden = !niche;
      if (!niche) return;
      byId('plade-navn').textContent = niche.name;
      byId('plade-score').textContent = gradeText(niche.total);
      plate.setAttribute('aria-label', `${niche.name}, ${gradeText(niche.total)}. Åbn kortet`);
    },
  };
};
