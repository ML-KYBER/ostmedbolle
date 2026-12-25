export const rootElement = document.documentElement;
export const narrowScreen = matchMedia('(max-width: 40rem)');
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
export const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
export const isEmbedded = window.parent !== window;

export const isAppleDevice = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const MONTHS = [
  'januar',
  'februar',
  'marts',
  'april',
  'maj',
  'juni',
  'juli',
  'august',
  'september',
  'oktober',
  'november',
  'december',
];
const CONFETTI_COLORS = ['#FFB43F', '#FF632C', '#FFE7A0', '#F7C548', '#2B1D14', '#D9944F'];

export const BACK_ICON = 'M14.5 6 8.5 12l6 6';
export const FORWARD_ICON = 'M9.5 6l6 6-6 6';
export const SEARCH_ICON = ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', 'M15.5 15.5 20 20'];
export const SHARE_ICON = ['M12 3.5v11', 'M8 7.5l4-4 4 4', 'M8.5 10.5H6v9.5h12v-9.5h-2.5'];
export const RESTART_ICON = ['M4 12a8 8 0 1 0 2.4-5.7', 'M4 4v4.5h4.5'];
export const TRAIN_ICON =
  'M8 4h8a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM5 11h14M8.5 20.5 10 17M15.5 20.5 14 17';

export const isDarkMode = () => rootElement.classList.contains('dark');

export const hasMap = () => !rootElement.classList.contains('uden-kort');

export const directionsUrl = (lat, lon) =>
  isAppleDevice
    ? `https://maps.apple.com/?daddr=${lat},${lon}`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;

export const query = selector => document.querySelector(selector);

export const createElement = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
};

export const createButton = (className, text) => {
  const button = createElement('button', className, text);
  button.type = 'button';
  return button;
};

export const createSvgElement = (tag, attributes = {}) => {
  const element = document.createElementNS(SVG_NAMESPACE, tag);
  for (const name in attributes) element.setAttribute(name, attributes[name]);
  return element;
};

export const createIcon = (...paths) => {
  const icon = createSvgElement('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  for (const d of paths) icon.append(createSvgElement('path', { d }));
  return icon;
};

export const createBunImage = (bunNumber, width, height) => {
  const image = createElement('img');
  image.src = `../assets/bun-${bunNumber}.svg`;
  image.alt = '';
  image.width = width;
  image.height = height;
  return image;
};

export const createProgressBar = (total, done, active = done) => {
  const bar = createElement('div', 'q-bar');
  for (let i = 0; i < total; i++) {
    const stepClass = i === active ? 'nu' : null;
    bar.append(createElement('i', i < done ? 'ok' : stepClass));
  }
  return bar;
};

export const createExternalLink = (className, text, href) => {
  const link = createElement('a', className, text);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
};

export const createPrivacyNote = text => {
  const note = createElement('p', 'fint', text);
  const link = createElement('a', null, 'Læs mere');
  link.href = '/#privatliv';
  link.target = '_top';
  note.append(link);
  return note;
};

export const formatPrice = amount => `${Math.round(amount)} kr.`;

export const formatScore = score => score.toFixed(1).replace('.', ',');

export const fullSetScoreParts = score => [
  createElement('strong', null, formatScore(score)),
  createElement('small', null, 'med kaffe og sødt'),
];

export const formatDate = isoDate =>
  new Date(`${isoDate}T12:00:00`).toLocaleDateString('da-DK', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

export const joinWithAnd = items =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} og ${items.at(-1)}` : items[0];

export const formatDistance = meters =>
  meters < 1000
    ? `${Math.round(meters / 10) * 10}\u00a0m`
    : `${(meters / 1000).toFixed(1).replace('.', ',')}\u00a0km`;

export const formatLongDistance = meters =>
  meters < 100000
    ? formatDistance(meters)
    : `${Math.round(meters / 1000).toLocaleString('da')}\u00a0km`;

export const monthName = (round, capitalised) => {
  const name = MONTHS[+round.slice(5) - 1];
  return capitalised ? name[0].toUpperCase() + name.slice(1) : name;
};

export const nextMonthName = round => MONTHS[+round.slice(5) % 12];

export const formatVoteCount = count => `${count} ${count === 1 ? 'stemme' : 'stemmer'}`;

export const normalizeSearchText = text =>
  text
    .toLocaleLowerCase('da')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o');

export const readStored = key => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {}
  return null;
};

export const writeStored = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};

export const removeStored = key => {
  try {
    localStorage.removeItem(key);
  } catch {}
};

export const shareOrCopy = async (shareData, clipboardText) => {
  if (navigator.share) {
    try {
      await navigator.share(shareData);
      return false;
    } catch (error) {
      if (error.name === 'AbortError') return false;
    }
  }
  try {
    await navigator.clipboard.writeText(clipboardText);
  } catch {
    return false;
  }
  return true;
};

export const flashCopied = button => {
  button.classList.add('ok');
  setTimeout(() => button.classList.remove('ok'), 1800);
};

export const launchConfetti = origin => {
  if (reducedMotion.matches) return;
  const box = origin.getBoundingClientRect(),
    container = createElement('div', 'konfetti');
  document.body.append(container);
  for (let i = 0; i < 48; i++) {
    const piece = createElement('i', i % 3 ? null : 'tri');
    piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    piece.style.left = `${box.left + box.width / 2}px`;
    piece.style.top = `${box.top + box.height / 2}px`;
    container.append(piece);
    const angle = Math.random() * Math.PI * 2,
      speed = 110 + Math.random() * 230;
    piece.animate(
      [
        { transform: 'translate(0,0) rotate(0)', opacity: 1 },
        {
          transform: `translate(${Math.cos(angle) * speed}px,${Math.sin(angle) * speed - 90}px) rotate(${Math.random() * 540}deg)`,
          opacity: 1,
          offset: 0.5,
        },
        {
          transform: `translate(${Math.cos(angle) * speed * 1.25}px,${Math.sin(angle) * speed + 280}px) rotate(${Math.random() * 900}deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 1500 + Math.random() * 700,
        easing: 'cubic-bezier(.2,.7,.4,1)',
        fill: 'forwards',
      },
    );
  }
  setTimeout(() => container.remove(), 2400);
};
