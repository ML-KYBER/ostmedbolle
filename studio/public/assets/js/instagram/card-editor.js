import { h, icon } from '../core/dom.js';
import { notify } from '../core/shell.js';
import { cardFacts, captionText } from './card-text.js';
import { drawCard, loadCardAssets } from './card-draw.js';
import { attachDrag, loadPhoto } from './card-photo.js';
import { canShareFiles, encodeJpeg, shareJpeg } from './card-output.js';
import { saveFile } from '../core/download-file.js';

const FORMATS = [
  ['opslag', 'Opslag 4:5'],
  ['story', 'Story 9:16'],
];
const SETTLE_MS = 400;

export function cardEditor(place, visit) {
  const facts = cardFacts(place, visit);
  const caption = captionText(facts);
  const placement = { x: 0, y: 0, zoom: 1 };
  const view = { format: 'opslag', art: null };
  let alive = true;
  let frame = 0;
  let settle = 0;
  let photo = null;
  let encoded = null;

  const canvas = h('canvas', {
    role: 'img',
    tabIndex: -1,
    'aria-label': 'Kortet til Instagram. Træk i fotoet for at flytte det.',
  });
  const hint = h('span.ig-plads', { 'aria-hidden': 'true' }, 'Dit foto her');
  const card = h('div.ig-kort', canvas, hint);
  const message = h('p.besked', { role: 'alert', hidden: true });
  const zoom = h('input', {
    type: 'range',
    min: 1,
    max: 3,
    step: 0.01,
    value: 1,
    'aria-label': 'Zoom',
    oninput: () => {
      placement.zoom = Number(zoom.value);
      redraw();
    },
  });
  const zoomRow = h('label.ig-zoom', { hidden: true }, h('span', 'Zoom'), zoom);

  function say(text) {
    message.textContent = text;
    message.hidden = text === '';
  }

  function paint() {
    frame = 0;
    if (!alive || !view.art) return;
    drawCard(canvas, { format: view.format, photo, placement, facts, assets: view.art });
    canvas.dataset.format = view.format;
    canvas.dataset.photo = photo ? 'ja' : 'nej';
    canvas.dataset.x = placement.x.toFixed(3);
    canvas.dataset.y = placement.y.toFixed(3);
    canvas.dataset.zoom = placement.zoom.toFixed(2);
    encoded = null;
    clearTimeout(settle);
    settle = setTimeout(() => blob().catch(() => null), SETTLE_MS);
  }

  function redraw() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function blob() {
    if (frame) {
      cancelAnimationFrame(frame);
      paint();
    }
    encoded ??= encodeJpeg(canvas);
    return encoded;
  }

  const fileName = () => `bmo-${place.slug.replace(/[^\w-]/g, '')}-${view.format}.jpg`;

  async function pick() {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    say('');
    try {
      const next = await loadPhoto(file);
      if (!alive) return;
      if (photo) photo.width = 0;
      photo = next;
      Object.assign(placement, { x: 0, y: 0, zoom: 1 });
      zoom.value = '1';
      zoomRow.hidden = false;
      canvas.tabIndex = 0;
      hint.hidden = true;
      redraw();
    } catch {
      say('Det billede kunne ikke åbnes. Prøv et andet.');
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(caption);
      notify('Teksten er kopieret.');
    } catch {
      say('Teksten kunne ikke kopieres. Markér den og kopiér selv.');
    }
  }

  async function download() {
    try {
      saveFile(fileName(), await blob());
    } catch {
      say('Billedet kunne ikke gemmes. Prøv igen.');
    }
  }

  async function share() {
    try {
      await shareJpeg(await blob(), fileName());
    } catch {
      say('Deling lykkedes ikke. Hent billedet i stedet.');
    }
  }

  const input = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: pick });
  const formats = FORMATS.map(([name, label]) => [
    name,
    h(
      'button',
      {
        type: 'button',
        'aria-current': name === view.format ? 'true' : null,
        onclick: () => {
          view.format = name;
          card.classList.toggle('story', name === 'story');
          for (const [other, button] of formats) {
            if (other === name) button.setAttribute('aria-current', 'true');
            else button.removeAttribute('aria-current');
          }
          redraw();
        },
      },
      label,
    ),
  ]);
  const downloadButton = h(
    'button.btn.lille',
    { type: 'button', disabled: true, onclick: download },
    icon('hent', 's'),
    'Hent billede',
  );
  const shareButton = canShareFiles()
    ? h(
        'button.btn.lille.ost.ig-del',
        { type: 'button', disabled: true, onclick: share },
        'Del billedet',
      )
    : null;

  attachDrag(canvas, { photo: () => photo, format: () => view.format, placement, redraw });
  loadCardAssets().then(
    art => {
      if (!alive) return;
      view.art = art;
      downloadButton.disabled = false;
      if (shareButton) shareButton.disabled = false;
      redraw();
    },
    () => say('Kortet kunne ikke tegnes. Prøv at åbne siden igen.'),
  );

  const node = h(
    'div.ig-to',
    h(
      'div.stak',
      h(
        'div.seg',
        formats.map(([, button]) => button),
      ),
      card,
    ),
    h(
      'div.stak',
      h(
        'div.knapper',
        h(
          'button.btn.lille.papir',
          { type: 'button', onclick: () => input.click() },
          icon('foto', 's'),
          'Vælg foto',
        ),
        downloadButton,
        shareButton,
      ),
      zoomRow,
      message,
      h(
        'div.kort',
        h(
          'div.kort-hoved',
          h('h2', 'Tekst til opslaget'),
          h('button.btn.lille.ost', { type: 'button', onclick: copy }, icon('kopi', 's'), 'Kopiér'),
        ),
        h('p.tekstboks', caption),
      ),
      h(
        'p.note',
        icon('laas', 's'),
        'Fotoet bliver på telefonen. Placering og kameradata fjernes, før billedet gemmes.',
      ),
    ),
    input,
  );

  return {
    node,
    dispose() {
      alive = false;
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      if (photo) photo.width = 0;
    },
  };
}
