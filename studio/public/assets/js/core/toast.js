import { h, byId, clear, leave } from './dom.js';

const UNDO_SECONDS = 10;
const TOAST_MS = 4000;

let toastTimer = 0;
let toastCount = 0;

function hideToast() {
  clearInterval(toastTimer);
  toastCount += 1;
  clear(byId('toast'));
}

function fadeToast() {
  leave(byId('toast'));
  hideToast();
}

function lift(toast) {
  const tops = [byId('app').querySelector('.faner'), byId('handling')]
    .filter(bar => {
      if (!bar || bar.hidden) return false;
      const style = getComputedStyle(bar);
      return style.position === 'fixed' && style.display !== 'none';
    })
    .map(bar => bar.getBoundingClientRect().top);
  const top = Math.min(innerHeight, ...tops);
  if (top < innerHeight)
    toast.style.setProperty('--over', `${Math.round(innerHeight - top + 10)}px`);
  else toast.style.removeProperty('--over');
}

export function notify(text, { undo } = {}) {
  hideToast();
  const mine = toastCount;
  const toast = byId('toast');
  lift(toast);
  toast.append(h('span', text));
  if (!undo) {
    toastTimer = setTimeout(() => mine === toastCount && fadeToast(), TOAST_MS);
    return hideToast;
  }
  const deadline = Date.now() + UNDO_SECONDS * 1000;
  const counter = h('span.ned', { 'aria-hidden': 'true' }, String(UNDO_SECONDS));
  let used = false;
  const button = h(
    'button.btn.lille.papir',
    {
      type: 'button',
      onclick: async () => {
        if (used) return;
        used = true;
        button.disabled = true;
        try {
          await undo();
          notify('Fortrudt');
        } catch {
          notify('Det kunne ikke fortrydes');
        }
      },
    },
    'Fortryd',
  );
  toast.append(button, counter);
  toastTimer = setInterval(() => {
    const left = Math.ceil((deadline - Date.now()) / 1000);
    if (left <= 0) fadeToast();
    else counter.textContent = String(left);
  }, 250);
  return hideToast;
}
