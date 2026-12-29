import { giveFocus, openedByKeyboard } from '../core/quiet-focus.js';
import { addStylesheet, makeHtml, makeSymbol, townSheet } from '../core/elements.js';
import { reduced } from './figures.js';

const STYLE = '/assets/css/town/dialogue.css';
const LONG_LABEL = 11;
const TYPE_MS = 24;
const TYPE_MAX_MS = 2200;
const LEAVE_MS = 200;

let styled = null;
const sheets = new Map();
let current = null;
let leaving = Promise.resolve();
let counter = 0;

const modifier = event => ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(event.key);

function loadStyle() {
  styled ??= addStylesheet(STYLE).catch(() => {});
  return styled;
}

function portraitOf(portrait) {
  return typeof portrait === 'string' ? { sheet: townSheet(), id: portrait } : portrait;
}

async function hasSymbol({ sheet, id }) {
  if (!sheets.has(sheet))
    sheets.set(
      sheet,
      fetch(sheet)
        .then(response => (response.ok ? response.text() : ''))
        .catch(() => ''),
    );
  return new RegExp(`id="${id}"`).test(await sheets.get(sheet));
}

function portraitNode({ sheet, id }) {
  const frame = document.createElement('span');
  frame.className = 'dialogue-medalje';
  frame.setAttribute('aria-hidden', 'true');
  frame.append(
    makeSymbol(`${sheet}#${id}`, { viewBox: '12 24 96 96', class: 'dialogue-portraet' }),
  );
  return frame;
}

function typing(dialogue, shown, rest, text) {
  const total = text.length;
  const step = Math.min(TYPE_MS, TYPE_MAX_MS / Math.max(total, 1));
  const startedAt = performance.now();
  const show = count => {
    shown.textContent = text.slice(0, count);
    rest.textContent = text.slice(count);
  };
  const frame = now => {
    dialogue.frame = 0;
    const count = Math.min(total, Math.floor((now - startedAt) / step));
    show(count);
    if (count < total) dialogue.frame = requestAnimationFrame(frame);
    else typed(dialogue);
  };
  dialogue.finishTyping = () => {
    cancelAnimationFrame(dialogue.frame);
    dialogue.frame = 0;
    show(total);
    typed(dialogue);
  };
  show(0);
  dialogue.frame = requestAnimationFrame(frame);
}

function typed(dialogue) {
  if (dialogue.typed) return;
  dialogue.typed = true;
  dialogue.finishTyping = null;
  if (dialogue.options.autoClose)
    dialogue.timer = setTimeout(() => close(dialogue, null), dialogue.options.autoClose);
}

function build(dialogue) {
  const { speaker, text = '', title, choices = [], more, portrait } = dialogue.options;
  const id = `dialogue-${++counter}`;
  const box = makeHtml('div', {
    class: 'dialogue',
    role: 'dialog',
    'aria-labelledby': `${id}-navn`,
    'aria-describedby': `${id}-tekst`,
    tabindex: '-1',
  });
  if (choices.some(choice => choice.label.length >= LONG_LABEL)) box.classList.add('lang');
  if (dialogue.portrait) {
    box.classList.add('med-portraet');
    box.append(portraitNode(portraitOf(portrait)));
  }
  box.append(makeHtml('p', { class: 'dialogue-navn', id: `${id}-navn` }, speaker));
  const body = makeHtml('div', { class: 'dialogue-krop' });
  if (title) body.append(makeHtml('h2', { class: 'dialogue-titel' }, title));
  const paragraph = makeHtml('p', { class: 'dialogue-tekst', id: `${id}-tekst` });
  const shown = makeHtml('span', { class: 'dialogue-skrevet' });
  const rest = makeHtml('span', { class: 'dialogue-rest' });
  paragraph.append(shown, rest);
  body.append(paragraph);
  box.append(body);
  if (more) {
    const link = makeHtml('a', { class: 'dialogue-mere', href: more.href }, more.label);
    link.addEventListener('click', event => dialogue.options.onMore?.(event));
    box.append(link);
  }
  if (choices.length > 0) {
    const row = makeHtml('div', { class: 'dialogue-valg' });
    for (const choice of choices) {
      const button = makeHtml(
        'button',
        { type: 'button', class: 'dialogue-knap', 'data-valg': choice.id },
        choice.label,
      );
      button.addEventListener('click', () => close(dialogue, choice.id));
      row.append(button);
    }
    box.append(row);
  }
  box.addEventListener('pointerdown', () => dialogue.finishTyping?.());
  dialogue.body = body;
  body.addEventListener('scroll', () => markScroll(body), { passive: true });
  dialogue.box = box;
  dialogue.text = text;
  dialogue.shown = shown;
  dialogue.rest = rest;
  return box;
}

function fitLine(body) {
  const text = body.querySelector('.dialogue-tekst');
  const oneLine = text.offsetHeight < 1.5 * parseFloat(getComputedStyle(text).lineHeight);
  body.classList.toggle('en-linje', oneLine && !body.querySelector('.dialogue-titel'));
}

function dodgeFooter(box) {
  const parts = [...(document.querySelector('footer')?.children ?? [])];
  const mine = box.getBoundingClientRect();
  const covered = parts.some(part => {
    const rect = part.getBoundingClientRect();
    return (
      rect.width > 0 &&
      rect.left < mine.right &&
      rect.right > mine.left &&
      rect.top < mine.bottom &&
      rect.bottom > mine.top
    );
  });
  document.documentElement.classList.toggle('dialog-fod', covered);
}

function fitChoices(box) {
  const row = box.querySelector('.dialogue-valg');
  if (row && row.scrollWidth > row.clientWidth + 1) box.classList.add('lang');
}

function markScroll(body) {
  body.classList.toggle('rulle', body.scrollHeight - body.scrollTop - body.clientHeight > 4);
}

function onKey(event) {
  const dialogue = current;
  if (!dialogue?.box || dialogue.aside) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    return close(dialogue, null);
  }
  if (event.key === 'Tab') dialogue.keyboard = true;
  if (modifier(event) || event.key === 'Tab') return;
  if (dialogue.options.autoClose) return close(dialogue, null);
  dialogue.finishTyping?.();
}

function onPointer(event) {
  const dialogue = current;
  if (!dialogue?.box || dialogue.aside) return;
  if (dialogue.options.autoClose) close(dialogue, null);
  else if (!dialogue.box.contains(event.target)) dialogue.finishTyping?.();
}

async function start(dialogue) {
  const wanted = dialogue.options.portrait;
  const [, , isDrawn] = await Promise.all([
    leaving,
    loadStyle(),
    wanted ? hasSymbol(portraitOf(wanted)) : false,
  ]);
  if (dialogue.done) return;
  dialogue.portrait = Boolean(wanted) && isDrawn;
  const box = build(dialogue);
  document.body.append(box);
  dodgeFooter(box);
  document.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', onPointer, true);
  box.focus({ preventScroll: true });
  fitLine(dialogue.body);
  fitChoices(box);
  markScroll(dialogue.body);
  dialogue.refit = () => {
    fitChoices(box);
    fitLine(dialogue.body);
    markScroll(dialogue.body);
  };
  addEventListener('resize', dialogue.refit);
  document.dispatchEvent(new CustomEvent('dialogue:open', { detail: { element: box } }));
  dialogue.watch = new ResizeObserver(() => {
    markScroll(dialogue.body);
    dodgeFooter(box);
    document.dispatchEvent(new CustomEvent('dialogue:resize', { detail: { element: box } }));
  });
  dialogue.watch.observe(box);
  dialogue.watch.observe(dialogue.shown.parentElement);
  if (reduced() || !dialogue.text) {
    dialogue.shown.textContent = dialogue.text;
    typed(dialogue);
  } else typing(dialogue, dialogue.shown, dialogue.rest, dialogue.text);
}

function close(dialogue, value) {
  if (dialogue.done) return;
  dialogue.done = true;
  clearTimeout(dialogue.timer);
  cancelAnimationFrame(dialogue.frame);
  if (current === dialogue) current = null;
  const { box, opener } = dialogue;
  if (box) {
    removeEventListener('resize', dialogue.refit);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('pointerdown', onPointer, true);
    const wait = reduced() ? 0 : LEAVE_MS;
    box.classList.add('ud');
    box.inert = true;
    document.documentElement.classList.remove('dialog-fod');
    leaving = new Promise(resolve =>
      setTimeout(() => {
        box.remove();
        resolve();
      }, wait),
    );
    if (opener?.isConnected && opener !== document.body) giveFocus(opener, dialogue.keyboard);
    dialogue.watch?.disconnect();
    document.dispatchEvent(new CustomEvent('dialogue:close', { detail: { element: box } }));
  }
  dialogue.settle(value);
}

/** How much of the screen's lower edge the box will take, for whoever has to make room for it. */
export async function roomForDialogue(options) {
  await loadStyle();
  const dialogue = { options };
  const box = build(dialogue);
  dialogue.shown.textContent = dialogue.text;
  box.style.visibility = 'hidden';
  box.inert = true;
  document.body.append(box);
  fitLine(dialogue.body);
  fitChoices(box);
  const name = box.querySelector('.dialogue-navn');
  const room = innerHeight - box.offsetTop - Math.min(0, name.offsetTop);
  box.remove();
  return room;
}

export const dialogueOpen = () => Boolean(current?.box);

export function openDialogue(options) {
  if (current) close(current, null);
  const opener = document.activeElement;
  const dialogue = {
    options,
    done: false,
    opener,
    aside: false,
    keyboard: openedByKeyboard(opener),
  };
  const promise = new Promise(resolve => (dialogue.settle = resolve));
  current = dialogue;
  start(dialogue);
  return Object.assign(promise, {
    close: (value = null) => close(dialogue, value),
    aside(on) {
      dialogue.aside = on;
      dialogue.box?.classList.toggle('vent', on);
      if (dialogue.box) dialogue.box.inert = on;
      if (!on && dialogue.box && !dialogue.box.contains(document.activeElement))
        dialogue.box.focus({ preventScroll: true });
    },
  });
}
