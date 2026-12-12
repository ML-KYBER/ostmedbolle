import { closestPlaces, formatScore, shareText } from './bake-compare.js';

const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

export const showScores = (root, scores) => {
  for (const key of ['bolle', 'smor', 'ost', 'total']) {
    root.querySelector(`[data-score="${key}"]`).textContent = formatScore(scores[key]);
  }
};

export const renderPlaces = (list, places) => {
  list.replaceChildren();
  for (const place of places) {
    const item = element('li');
    const link = element('a', 'sted-link', `${place.name}, ${place.area}`);
    link.href = `/kort/#${place.slug}`;
    const detail = element(
      'span',
      'sted-tal',
      `bolle ${formatScore(place.bolle)}, smør ${formatScore(place.smor)}, ost ${formatScore(place.ost)}, i alt ${formatScore(place.total)}`,
    );
    item.append(link, detail);
    list.append(item);
  }
};

export const loadClosest = async scores => {
  const { steder } = await import('../kort/js/place-data.js');
  return closestPlaces(scores, steder);
};

export const shareResult = async (scores, url) => {
  const text = shareText(scores, url);
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Bollesimulatoren', text });
      return 'Delt.';
    } catch (error) {
      if (error?.name === 'AbortError') return '';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'Teksten og linket er kopieret.';
  } catch {
    return 'Kopiér linket fra adresselinjen.';
  }
};
