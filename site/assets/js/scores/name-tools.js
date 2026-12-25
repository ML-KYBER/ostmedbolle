import { nameInput, query, savedMessage } from '../core/dom.js';
import { state } from '../core/state.js';
import { giveFocus, openedByKeyboard } from '../core/quiet-focus.js';
import { sameName } from './name-rules.js';
import {
  forgetName,
  normalizeKey,
  ownNames,
  rememberRecovered,
  storedKey,
  validKey,
} from './name-key.js';

export const NAME_TEXT = {
  taken: 'Det navn er optaget. Prøv et andet.',
  format: 'Navnet skal være 3 til 12 tegn: bogstaver, tal, mellemrum eller bindestreg.',
  refused: 'Det navn går ikke. Prøv et andet.',
  limit: 'Du har allerede tre navne i denne browser.',
  rate: 'Rolig nu. Prøv igen om lidt.',
  full: 'Du kan højst have tre navne. Slip et navn først.',
  code: 'Koden passer ikke.',
  failed: 'Det lykkedes ikke. Prøv igen.',
  release: 'Slip navnet',
  confirm: 'Slet navnet og dets scores?',
  released: 'Navnet er slettet.',
};

const failureText = err =>
  ({ kode: NAME_TEXT.code, rate: NAME_TEXT.rate, graense: NAME_TEXT.full })[err && err.code] ||
  NAME_TEXT.failed;

export const recoveredText = count =>
  `Du har fået ${count} ${count === 1 ? 'navn' : 'navne'} tilbage.`;

export function createNameTools(config) {
  const {
    own,
    box,
    heading,
    codeInput,
    fetchButton,
    found,
    status,
    note,
    input,
    pickable,
    game,
    focusTarget,
    changed,
  } = config;
  let sureTimer = 0;

  const showStatus = text => {
    status.textContent = text;
    status.hidden = false;
  };

  const markPicked = () => {
    if (!pickable) return;
    own
      .querySelectorAll('.nm-pick')
      .forEach(button =>
        button.setAttribute('aria-pressed', String(sameName(button.textContent, input.value))),
      );
  };

  const disarm = button => {
    clearTimeout(sureTimer);
    button.textContent = NAME_TEXT.release;
    button.classList.remove('sure');
  };

  const render = () => {
    const names = ownNames();
    if (note) note.hidden = Boolean(storedKey());
    own.hidden = !names.length;
    if (heading) heading.hidden = !names.length;
    own.replaceChildren(
      ...names.map(name => {
        const item = document.createElement('li');
        const label = document.createElement(pickable ? 'button' : 'span');
        if (pickable) {
          label.type = 'button';
          label.className = 'nm-pick';
        } else label.className = 'top-mit';
        label.textContent = name;
        const slip = document.createElement('button');
        slip.type = 'button';
        slip.className = 'nm-slip';
        slip.dataset.navn = name;
        slip.textContent = NAME_TEXT.release;
        slip.setAttribute('aria-label', `${NAME_TEXT.release} ${name}`);
        item.append(label, slip);
        return item;
      }),
    );
    markPicked();
  };

  const reset = () => {
    box.open = false;
    codeInput.value = '';
    found.hidden = true;
    found.textContent = '';
    render();
  };

  async function release(slip, api) {
    const name = slip.dataset.navn;
    const byKeyboard = openedByKeyboard(slip);
    const at = [...own.querySelectorAll('.nm-slip')].indexOf(slip);
    slip.disabled = true;
    try {
      await api({ action: 'slip', game: game(), kode: storedKey(), navn: name });
      forgetName(name);
      if (input && sameName(input.value, name)) input.value = '';
      render();
      showStatus(NAME_TEXT.released);
      const next = own.querySelectorAll('.nm-slip')[at] || own.querySelector('.nm-slip');
      giveFocus(focusTarget(next), byKeyboard);
      if (changed) changed('released');
    } catch (err) {
      slip.disabled = false;
      disarm(slip);
      showStatus(failureText(err));
    }
  }

  async function recover(api) {
    const key = normalizeKey(codeInput.value);
    const show = text => {
      found.textContent = text;
      found.hidden = false;
    };
    if (!validKey(key)) return show(NAME_TEXT.code);
    const med = storedKey() || undefined;
    const before = med === key ? [] : ownNames();
    fetchButton.disabled = true;
    try {
      const data = await api({ action: 'navne', game: game(), kode: key, med });
      const names = rememberRecovered(key, data.navne);
      if (!names.length) return show(NAME_TEXT.code);
      const back = names.filter(name => !before.some(old => sameName(old, name)));
      show(recoveredText(back.length));
      if (input) input.value = back[0] || names[0];
      codeInput.value = '';
      render();
      if (changed) changed('recovered');
    } catch (err) {
      show(failureText(err));
    } finally {
      fetchButton.disabled = false;
    }
  }

  const setup = api => {
    own.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.classList.contains('nm-pick')) {
        input.value = button.textContent;
        markPicked();
        giveFocus(input, openedByKeyboard(button));
        return;
      }
      if (!button.classList.contains('nm-slip')) return;
      if (button.classList.contains('sure')) return release(button, api);
      own.querySelectorAll('.nm-slip.sure').forEach(disarm);
      button.classList.add('sure');
      button.textContent = NAME_TEXT.confirm;
      clearTimeout(sureTimer);
      sureTimer = setTimeout(() => disarm(button), 8000);
    });
    own.addEventListener('focusout', event => {
      const button = event.target;
      if (button.classList && button.classList.contains('sure') && !button.disabled) disarm(button);
    });
    if (input) input.addEventListener('input', markPicked);
    fetchButton.addEventListener('click', () => recover(api));
    codeInput.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      recover(api);
    });
  };

  return { render, reset, setup };
}

const form = createNameTools({
  own: query('.nm-own'),
  box: query('.nm-har'),
  codeInput: query('#nm-kode'),
  fetchButton: query('.nm-hent'),
  found: query('.nm-fund'),
  status: savedMessage,
  note: query('.nm-note'),
  input: nameInput,
  pickable: true,
  focusTarget: () => nameInput,
  game: () => state.gameId || 'fang',
});

export const renderNameTools = form.render;
export const resetNameTools = form.reset;
export const setupNameTools = form.setup;
