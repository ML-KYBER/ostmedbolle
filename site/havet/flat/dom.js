import { make, makeSvg } from '../../assets/js/core/elements.js';

const drawing = (box, parts, className) => {
  const paths = parts.map(([d, name]) => makeSvg('path', name ? { d, class: name } : { d }));
  return makeSvg('svg', { viewBox: box, 'aria-hidden': 'true', class: className }, ...paths);
};

const HAND = [
  [
    'M34 74C25 66 15 57 11 50C7 43 15 38 21 44L28 51V17C28 9 40 9 40 17V38C43 34 51 35 52 41C56 38 62 40 63 46C68 44 73 48 73 54C73 66 69 73 63 82V94H37V82Z',
    'fl-hud',
  ],
  ['M40 38V50M52 42V52M63 47V55', 'fl-streg'],
  ['M35 87H65V98H35Z', 'fl-manchet'],
];

export const createDom = (host, labels, still) => {
  const root = make('div', still ? 'fl fl-rolig' : 'fl'),
    canvas = make('canvas', 'fl-lærred'),
    back = make('button', 'fl-tilbage'),
    status = make('p', 'fl-status'),
    bubble = make('div', 'fl-boble'),
    name = make('b', 'fl-navn'),
    text = make('p'),
    hint = make('div', 'fl-greb'),
    hintText = make('span'),
    choice = make('button', 'fl-valg');
  let bubbleTimer = 0;

  back.type = choice.type = 'button';
  back.setAttribute('aria-label', labels.tilbage);
  back.append(drawing('0 0 24 24', [['M15 5L8 12L15 19']], 'fl-pil'));
  canvas.tabIndex = 0;
  status.setAttribute('role', 'status');
  bubble.append(name, text);
  hint.append(make('i', 'fl-spor'), drawing('0 0 84 104', HAND, 'fl-hånd'), hintText);
  hint.setAttribute('aria-hidden', 'true');
  bubble.setAttribute('aria-hidden', 'true');
  choice.hidden = bubble.hidden = hint.hidden = true;
  root.append(canvas, back, bubble, hint, choice, status);
  host.append(root);

  const quiet = () => {
    clearTimeout(bubbleTimer);
    bubble.hidden = true;
  };

  return {
    root,
    canvas,
    back,
    quiet,
    label: value => canvas.setAttribute('aria-label', value),
    status: value => (status.textContent = value),
    say: (who, value, time = 4200) => {
      clearTimeout(bubbleTimer);
      name.textContent = who;
      name.hidden = !who;
      text.textContent = value.replace(/ (\S+)$/, '\u00a0$1');
      bubble.hidden = true;
      void bubble.offsetWidth;
      bubble.hidden = false;
      bubbleTimer = setTimeout(quiet, time);
    },
    hint: (kind, value) => {
      hint.hidden = !kind;
      if (!kind) return;
      hint.dataset.greb = kind;
      hintText.textContent = value;
    },
    choose: value =>
      new Promise(resolve => {
        choice.textContent = value;
        choice.hidden = false;
        choice.focus({ preventScroll: true });
        choice.onclick = () => {
          choice.hidden = true;
          canvas.focus({ preventScroll: true });
          resolve();
        };
      }),
    destroy: () => {
      clearTimeout(bubbleTimer);
      root.remove();
    },
  };
};
