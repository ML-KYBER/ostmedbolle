import { query } from '../core/dom.js';

const line = query('.borg-banner');
const fallback = line.textContent.trim();

let timer = 0;

const fill = (target, { open, opens }) => {
  if (!open && !opens) return target.replaceChildren(fallback);
  const dot = document.createElement('i');
  dot.className = open ? 'prik' : 'prik luk';
  dot.setAttribute('aria-hidden', 'true');
  target.replaceChildren(
    dot,
    open
      ? `${open} ${open === 1 ? 'sted har' : 'steder har'} åbent lige nu`
      : `Først åbent ${opens}`,
  );
};

const write = summary => fill(line, summary);

const refresh = summary => {
  clearTimeout(timer);
  if (document.hidden) return;
  write(summary());
  timer = setTimeout(refresh, 60050 - (Date.now() % 60000), summary);
};

export function setupOpenNow() {
  requestAnimationFrame(() =>
    setTimeout(() =>
      import('../../../kort/js/places/places.js')
        .then(({ openingSummary }) => {
          refresh(openingSummary);
          addEventListener('visibilitychange', () => refresh(openingSummary));
        })
        .catch(() => line.replaceChildren(fallback))
        .finally(() => line.classList.add('klar')),
    ),
  );
}
