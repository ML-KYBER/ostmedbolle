import { copenhagenDate } from '../core/day.js';

export function setupSeason(section) {
  const setSeason = () => {
    const [, month] = copenhagenDate();
    section.classList.toggle('vinter', month === 12 || month <= 2);
    section.classList.toggle('jul', month === 12);
  };
  setSeason();
  setInterval(setSeason, 60000);
  addEventListener('visibilitychange', () => !document.hidden && setSeason());
  new IntersectionObserver(
    entries =>
      section.classList.toggle(
        'vaagen',
        entries.some(entry => entry.isIntersecting),
      ),
    { threshold: 0.25 },
  ).observe(section);
}
