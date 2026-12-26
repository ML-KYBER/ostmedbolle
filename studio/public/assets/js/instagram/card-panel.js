import { h, icon } from '../core/dom.js';
import { canShareFiles } from './card-output.js';

const FORMATS = [
  ['opslag', 'Opslag 4:5'],
  ['story', 'Story 9:16'],
];

function formatButtons(card, current, choose) {
  const formats = FORMATS.map(([name, label]) => [
    name,
    h(
      'button',
      {
        type: 'button',
        'aria-current': name === current ? 'true' : null,
        onclick: () => {
          card.classList.toggle('story', name === 'story');
          for (const [other, button] of formats) {
            if (other === name) button.setAttribute('aria-current', 'true');
            else button.removeAttribute('aria-current');
          }
          choose(name);
        },
      },
      label,
    ),
  ]);
  return formats.map(([, button]) => button);
}

function outputButtons(actions) {
  const downloadButton = h(
    'button.btn.lille',
    { type: 'button', disabled: true, onclick: actions.download },
    icon('hent', 's'),
    'Hent billede',
  );
  const shareButton = canShareFiles()
    ? h(
        'button.btn.lille.ost.ig-del',
        { type: 'button', disabled: true, onclick: actions.share },
        'Del billedet',
      )
    : null;
  return { downloadButton, shareButton };
}

function captionCard(caption, copy) {
  return h(
    'div.kort',
    h(
      'div.kort-hoved',
      h('h2', 'Tekst til opslaget'),
      h('button.btn.lille.ost', { type: 'button', onclick: copy }, icon('kopi', 's'), 'Kopiér'),
    ),
    h('p.tekstboks', caption),
  );
}

export function cardPanel({ caption, format, actions }) {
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
    oninput: () => actions.zoom(Number(zoom.value)),
  });
  const zoomRow = h('label.ig-zoom', { hidden: true }, h('span', 'Zoom'), zoom);
  const input = h('input', {
    type: 'file',
    accept: 'image/*',
    hidden: true,
    onchange: actions.pick,
  });
  const formats = formatButtons(card, format, actions.format);
  const { downloadButton, shareButton } = outputButtons(actions);

  const node = h(
    'div.ig-to',
    h('div.stak', h('div.seg', formats), card),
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
      captionCard(caption, actions.copy),
      h(
        'p.note',
        icon('laas', 's'),
        'Fotoet bliver på telefonen. Placering og kameradata fjernes, før billedet gemmes.',
      ),
    ),
    input,
  );

  return { node, canvas, hint, message, zoom, zoomRow, input, downloadButton, shareButton };
}
