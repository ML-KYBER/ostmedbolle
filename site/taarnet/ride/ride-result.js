import { secondsText } from './ride-record.js';

const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

export const createResult = ({ onAgain, onUp, onShare }) => {
  const box = document.getElementById('resultat');
  const time = make('p', 'resultat-tid');
  const record = make('p', 'resultat-rekord');
  const note = make('p', 'resultat-besked');
  const row = make('p', 'resultat-knapper');
  const again = make('button', 'knap', 'Tril ned');
  const up = make('button', 'knap lys', 'Gå op');
  const share = make('button', 'knap lys', 'Del');
  for (const [button, id] of [
    [again, 'igen'],
    [up, 'op'],
    [share, 'del'],
  ]) {
    button.type = 'button';
    button.id = `resultat-${id}`;
  }
  let clear = 0;
  row.append(again, up, share);
  box.replaceChildren(time, record, row, note);

  again.addEventListener('click', () => onAgain());
  up.addEventListener('click', () => onUp());
  share.addEventListener('click', async () => {
    share.disabled = true;
    const message = await onShare();
    share.disabled = false;
    note.textContent = message;
    clearTimeout(clear);
    clear = setTimeout(() => (note.textContent = ''), 4500);
  });

  return {
    show: ({ seconds, best, before }) => {
      note.textContent = '';
      time.textContent = `Du trillede ned på ${secondsText(seconds)} sekunder.`;
      record.textContent = best
        ? 'Ny rekord!'
        : `Din bedste tid er ${secondsText(before)} sekunder.`;
      box.hidden = false;
      document.body.dataset.resultat = 'ja';
      again.focus({ preventScroll: true });
    },
    hide: () => {
      box.hidden = true;
      document.body.dataset.resultat = '';
    },
    get isOpen() {
      return !box.hidden;
    },
  };
};
