import { leave } from '../core/dom.js';

const WAITING = 'Venter på Face ID.';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function trapKeys(sheet, close) {
  return event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(false);
    } else if (event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      const items = [...sheet.querySelectorAll('button:not([disabled])')];
      const index = items.indexOf(document.activeElement);
      const step = event.shiftKey ? -1 : 1;
      items[(index + step + items.length) % items.length]?.focus();
    }
  };
}

export function openStepUpSheet(attempt) {
  return new Promise(resolve => {
    const opener = document.activeElement;
    const byKeyboard = opener?.matches(':focus-visible');
    const title = element('h2', null, 'Bekræft med Face ID');
    const text = element('p', 'sub', 'Det her kræver, at du lige viser, at det er dig.');
    const note = element('p', 'besked');
    const go = element('button', 'btn', 'Brug Face ID');
    const cancel = element('button', 'btn papir', 'Annuller');
    const buttons = element('div', 'knapper');
    const dim = element('div', 'daemper');
    const sheet = element('div', 'ark trin-ark');
    const icon = document.getElementById('ind-knap')?.querySelector('svg');
    const behind = [document.getElementById('app'), document.getElementById('login')].filter(
      Boolean,
    );
    const inertBefore = behind.map(node => node.inert);
    let settled = false;
    let controller = null;
    title.id = 'trin-titel';
    note.setAttribute('role', 'status');
    go.type = 'button';
    cancel.type = 'button';
    if (icon) go.prepend(icon.cloneNode(true));
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'trin-titel');
    buttons.append(cancel, go);
    sheet.append(title, text, note, buttons);
    const finish = passed => {
      if (settled) return;
      settled = true;
      controller?.abort();
      window.removeEventListener('keydown', onKey, true);
      behind.forEach((node, index) => {
        node.inert = inertBefore[index];
      });
      leave(dim);
      leave(sheet, 'ark-vaek');
      dim.remove();
      sheet.remove();
      if (byKeyboard && opener.isConnected) opener.focus({ preventScroll: true });
      resolve(passed);
    };
    const onKey = trapKeys(sheet, finish);
    dim.addEventListener('click', () => finish(false));
    cancel.addEventListener('click', () => finish(false));
    go.addEventListener('click', async () => {
      go.disabled = true;
      note.textContent = WAITING;
      controller = new AbortController();
      const outcome = await attempt(controller.signal);
      if (settled) return;
      go.disabled = false;
      if (typeof outcome === 'boolean') finish(outcome);
      else note.textContent = outcome;
    });
    behind.forEach(node => {
      node.inert = true;
    });
    document.body.append(dim, sheet);
    window.addEventListener('keydown', onKey, true);
    go.focus();
  });
}
