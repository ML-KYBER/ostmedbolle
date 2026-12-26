import { whenStill } from '../town/still.js';

const SEAM = 277;
const ROCK = 300;
const REACH = 720;

export function setupGround(section) {
  const strip = section.querySelector('.gade-strip');
  const ground = section.querySelector('.gade-klippe.grund');
  const foot = document.querySelector('footer');
  const motto = foot?.querySelector('.motto');
  if (!strip || !ground || !motto) return;
  let start = 0;
  let from = 0;
  let to = 0;
  let shown = '';
  let rocky = false;
  let near = false;

  const stateAt = seam => {
    if (seam >= to) return '';
    return seam <= from ? 'klippe' : `${Math.round(seam - from)}px`;
  };
  const show = event => {
    const scroll = event?.detail?.scroll ?? strip.scrollLeft;
    const seam = start + SEAM - scroll;
    const state = stateAt(seam);
    if (state !== shown) {
      shown = state;
      foot.classList.toggle('paa-klippe', state === 'klippe');
      foot.classList.toggle('delt', state.endsWith('px'));
      if (state.endsWith('px')) foot.style.setProperty('--brud', state);
      else foot.style.removeProperty('--brud');
    }
    const close = state === '' && seam - to < REACH;
    if (close !== near) {
      near = close;
      foot.classList.toggle('ved-brud', close);
    }
    const past = start + ROCK - scroll <= 0;
    if (past !== rocky) {
      rocky = past;
      section.classList.toggle('klippegrund', past);
    }
  };
  const measure = whenStill(() => {
    const edge = strip.getBoundingClientRect().left;
    const box = motto.getBoundingClientRect();
    start = ground.getBoundingClientRect().left - edge + strip.scrollLeft;
    from = box.left - edge;
    to = box.right - edge;
    show();
  });

  section.addEventListener('street:step', show);
  addEventListener('resize', measure);
  new ResizeObserver(measure).observe(foot);
  if (document.fonts?.ready) document.fonts.ready.then(measure);
  measure();
}
