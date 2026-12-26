import { notify } from '../core/shell.js';
import { cardFacts, captionText } from './card-text.js';
import { loadCardAssets } from './card-draw.js';
import { attachDrag, loadPhoto } from './card-photo.js';
import { shareJpeg } from './card-output.js';
import { cardPainter } from './card-painter.js';
import { cardPanel } from './card-panel.js';
import { saveFile } from '../core/download-file.js';

export function cardEditor(place, visit) {
  const facts = cardFacts(place, visit);
  const caption = captionText(facts);
  const placement = { x: 0, y: 0, zoom: 1 };
  const view = { format: 'opslag', art: null };
  const actions = { pick, copy, download, share, zoom: zoomTo, format: choose };
  const panel = cardPanel({ caption, format: view.format, actions });
  const { canvas, hint, message, zoom, zoomRow, input, downloadButton, shareButton } = panel;
  const painter = cardPainter(canvas, { facts, view, placement });

  function say(text) {
    message.textContent = text;
    message.hidden = text === '';
  }

  function zoomTo(value) {
    placement.zoom = value;
    painter.redraw();
  }

  function choose(format) {
    view.format = format;
    painter.redraw();
  }

  const fileName = () => `bmo-${place.slug.replace(/[^\w-]/g, '')}-${view.format}.jpg`;

  async function pick() {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    say('');
    try {
      const next = await loadPhoto(file);
      if (!painter.alive) return;
      if (painter.photo) painter.photo.width = 0;
      painter.photo = next;
      Object.assign(placement, { x: 0, y: 0, zoom: 1 });
      zoom.value = '1';
      zoomRow.hidden = false;
      canvas.tabIndex = 0;
      hint.hidden = true;
      painter.redraw();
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
      saveFile(fileName(), await painter.blob());
    } catch {
      say('Billedet kunne ikke gemmes. Prøv igen.');
    }
  }

  async function share() {
    try {
      await shareJpeg(await painter.blob(), fileName());
    } catch {
      say('Deling lykkedes ikke. Hent billedet i stedet.');
    }
  }

  attachDrag(canvas, {
    photo: () => painter.photo,
    format: () => view.format,
    placement,
    redraw: painter.redraw,
  });
  loadCardAssets().then(
    art => {
      if (!painter.alive) return;
      view.art = art;
      downloadButton.disabled = false;
      if (shareButton) shareButton.disabled = false;
      painter.redraw();
    },
    () => say('Kortet kunne ikke tegnes. Prøv at åbne siden igen.'),
  );

  return { node: panel.node, dispose: painter.stop };
}
