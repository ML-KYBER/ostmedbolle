import { h, icon } from '../core/dom.js';
import { notify } from '../core/shell.js';
import { state } from '../core/state.js';
import { openNote, sealNote } from '../keys/e2e-keys.js';
import { canUnlock, lockMessage, lockReason } from '../keys/lock-reasons.js';
import { stepUp } from '../keys/step-up.js';
import { saveVisit } from './editor-fields.js';
import { failureText } from './place-data.js';

/** What is written but not saved, by visit. The lock takes the field away, and not the text. */
const unsaved = new Map();

const title = () => h('span', icon('laas', 's'), 'Privat note');

const lockedParts = () => [
  title(),
  h('div.laast', `Låst. ${lockMessage()}`),
  canUnlock()
    ? h('button.btn.lille.papir', { type: 'button', onclick: () => stepUp('laas-op') }, 'Lås op')
    : '',
];

/** Saves when the field is left. Without an answer from the server the text stays where it is. */
function noteField(ctx, visit) {
  let opened = '';
  let before = '';
  let saving = null;
  const area = h('textarea', {
    rows: 3,
    maxlength: 1500,
    disabled: true,
    placeholder: 'Åbner noten',
    'aria-label': 'Privat note',
  });
  const message = h('small.fejl', { role: 'alert', hidden: true });
  const again = h(
    'button.btn.lille.papir',
    { type: 'button', hidden: true, onclick: () => save() },
    'Gem noten',
  );
  const say = (text, isUnsaved = false) => {
    message.textContent = text;
    message.hidden = text === '';
    again.hidden = !isUnsaved;
  };
  const send = async text => {
    try {
      const note = await sealNote(visit.uid, text);
      return await saveVisit(ctx, visit, { note }, 'Noten');
    } catch (error) {
      notify(error?.code === 'laast' ? error.message : failureText(error));
      return false;
    }
  };
  const run = async () => {
    const text = area.value.trim();
    if (text !== opened && !(await send(text))) {
      say('Noten er ikke gemt endnu.', true);
      return;
    }
    opened = text;
    before = text;
    const kept = unsaved.get(visit.uid);
    if (kept?.text.trim() === text) unsaved.delete(visit.uid);
    else if (kept) kept.before = text;
    say('');
  };
  /** Starts at once, since the lock can come next. What is written during a save gets the next one. */
  const save = async () => {
    const turn = saving ? saving.then(run) : run();
    saving = turn;
    await turn;
    if (saving === turn) saving = null;
  };
  const load = async () => {
    try {
      await ctx.queue;
      opened = (await openNote(visit.uid, visit.note)) ?? '';
    } catch {
      say('Noten kan ikke åbnes på denne enhed.');
      return;
    }
    const kept = unsaved.get(visit.uid);
    before = kept?.before ?? opened;
    area.value = kept?.text ?? opened;
    area.disabled = false;
    area.placeholder = '';
    if (!kept) return;
    if (before === opened || kept.text.trim() === opened) await save();
    else say('Noten er ændret et andet sted imens. Den her er ikke gemt.', true);
  };
  area.addEventListener('input', () => unsaved.set(visit.uid, { text: area.value, before }));
  // When the note was changed somewhere else, only the button puts this one in its place.
  area.addEventListener('blur', () => {
    if (before === opened) save();
  });
  return { parts: [title(), area, message, again], load };
}

export function noteBlock(ctx, visit) {
  const box = h('div.felt.hemmelig');
  let shown = null;
  const paint = () => {
    const now = state.locked ? lockReason() : 'aaben';
    if (shown === now) return;
    shown = now;
    if (state.locked) {
      box.replaceChildren(...lockedParts());
      return;
    }
    const { parts, load } = noteField(ctx, visit);
    box.replaceChildren(...parts);
    load();
  };
  ctx.notes.add(paint);
  paint();
  return box;
}
