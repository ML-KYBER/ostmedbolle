import { oneDecimal } from '../../../assets/js/core/text.js';
import {
  createReturnButton,
  deselectPlace,
  keyboardUsed,
  openSheet,
  replaceSheetContent,
  setAddress,
  sheet,
  sheetContent,
  updateToolbarButtons,
} from '../core/panel.js';
import { resetVote } from '../community/vote-data.js';
import { actions, state } from '../core/state.js';
import {
  MONTH_COUNT,
  allStats,
  endMapView,
  monthLabel,
  showMonthOnMap,
  startMapView,
} from './time-machine-map.js';
import {
  createButton,
  createElement,
  createSvgElement,
  formatPlaceCount,
  reducedMotion,
} from '../core/helpers.js';

const TITLE = 'Tidsmaskinen';
const PLAY_MS = 30000;
const LAST_STEP = MONTH_COUNT - 1;
const MAX_POP_JUMP = 3;
const CHART = { width: 320, height: 84, left: 44, right: 10, top: 12, bottom: 10 };

let view = null;
let stats = null;
let escapeHandlerInstalled = false;
let hookInstalled = false;

const priceText = stat => (stat.price == null ? '' : `${Math.round(stat.price)} kr.`);

const captionFor = step => {
  const stat = stats[step];
  const parts = [formatPlaceCount(stat.count)];
  if (stat.price != null) parts.push(`median ${priceText(stat)}`);
  if (stat.score != null) parts.push(`score ${oneDecimal(stat.score)}`);
  return `${monthLabel(step)}: ${parts.join(', ')}`;
};

const chartScale = () => {
  const prices = stats.map(stat => stat.price).filter(price => price != null);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const inner = CHART.width - CHART.left - CHART.right;
  return {
    low,
    high,
    x: step => CHART.left + (step / LAST_STEP) * inner,
    y: price =>
      CHART.top +
      (1 - (price - low) / (high - low || 1)) * (CHART.height - CHART.top - CHART.bottom),
  };
};

const pathUpTo = (scale, last) => {
  const points = [];
  for (let step = 0; step <= last; step++)
    if (stats[step].price != null)
      points.push(`${scale.x(step).toFixed(1)} ${scale.y(stats[step].price).toFixed(1)}`);
  return points.length ? `M${points.join(' L')}` : '';
};

const buildChart = () => {
  const scale = chartScale();
  const wrap = createElement('div', 'tid-spor');
  const svg = createSvgElement('svg', {
    viewBox: `0 0 ${CHART.width} ${CHART.height}`,
    role: 'img',
    'aria-label': `Medianprisen fra ${monthLabel(0)} til ${monthLabel(LAST_STEP)}`,
  });
  const ghost = createSvgElement('path', {
    class: 'tid-spor-bagved',
    d: pathUpTo(scale, LAST_STEP),
  });
  const line = createSvgElement('path', { class: 'tid-spor-linje' });
  const dot = createSvgElement('circle', { class: 'tid-spor-prik', r: '4.5' });
  const tip = createElement('p', 'fint tid-spor-tekst');
  for (const price of [scale.high, scale.low]) {
    const label = createSvgElement('text', {
      class: 'tid-spor-tal',
      x: String(CHART.left - 8),
      y: String(scale.y(price) + 4),
      'text-anchor': 'end',
    });
    label.textContent = `${Math.round(price)} kr.`;
    svg.append(label);
  }
  svg.append(ghost, line, dot);
  const showTip = (step, withMonth = false) => {
    const price = priceText(stats[step]).replace(' ', '\u00a0');
    if (!price) tip.textContent = monthLabel(step);
    else tip.textContent = withMonth ? `${monthLabel(step)}: median ${price}` : `Median ${price}`;
  };
  const hover = e => {
    const box = svg.getBoundingClientRect();
    const inner = CHART.width - CHART.left - CHART.right;
    const x = ((e.clientX - box.left) / box.width) * CHART.width;
    const step = Math.round(((x - CHART.left) / inner) * LAST_STEP);
    showTip(Math.min(LAST_STEP, Math.max(0, step)), true);
  };
  svg.addEventListener('pointermove', hover);
  svg.addEventListener('pointerdown', hover);
  svg.addEventListener('pointerleave', () => showTip(view.step));
  wrap.append(svg, tip);
  return {
    wrap,
    update: step => {
      line.setAttribute('d', pathUpTo(scale, step));
      const price = stats[step].price;
      dot.setAttribute('cx', scale.x(step).toFixed(1));
      dot.setAttribute('cy', price == null ? '-10' : scale.y(price).toFixed(1));
      showTip(step);
    },
  };
};

const buildTable = () => {
  const details = createElement('details', 'tid-tabel');
  const box = createElement('div', 'tid-tabel-boks');
  const table = createElement('table');
  const head = createElement('tr');
  const body = createElement('tbody');
  table.setAttribute('aria-label', 'Steder, median og score for hver måned');
  for (const name of ['Måned', 'Steder', 'Median', 'Score'])
    head.append(createElement('th', null, name));
  table.append(createElement('thead'), body);
  table.tHead.append(head);
  stats.forEach((stat, step) => {
    const row = createElement('tr');
    row.append(
      createElement('th', null, monthLabel(step)),
      createElement('td', null, String(stat.count)),
      createElement('td', null, priceText(stat) || '-'),
      createElement('td', null, stat.score == null ? '-' : oneDecimal(stat.score)),
    );
    body.append(row);
  });
  box.append(table);
  details.append(createElement('summary', null, 'Se som tabel'), box);
  return details;
};

const pause = () => {
  if (!view) return;
  clearInterval(view.timer);
  view.timer = 0;
  view.caption.setAttribute('aria-live', 'polite');
  if (view.playButton) view.playButton.textContent = 'Afspil';
};

const setStep = step => {
  const previous = view.step;
  const jump = step - previous;
  view.step = step;
  view.slider.value = String(step);
  view.slider.setAttribute('aria-valuetext', monthLabel(step));
  view.monthText.textContent = monthLabel(step);
  view.caption.textContent = captionFor(step);
  view.chart.update(step);
  showMonthOnMap(step, jump > 0 && jump <= MAX_POP_JUMP ? previous : null);
};

const play = () => {
  if (view.step >= LAST_STEP) setStep(0);
  view.caption.setAttribute('aria-live', 'off');
  view.playButton.textContent = 'Pause';
  view.timer = setInterval(() => {
    if (view.step >= LAST_STEP) pause();
    else setStep(view.step + 1);
  }, PLAY_MS / LAST_STEP);
};

const buildControls = () => {
  const slider = createElement('input', 'tid-slider');
  const monthText = createElement('p', 'tid-maaned');
  const buttons = createElement('div', 'tid-knapper');
  const todayButton = createButton('ig alt', 'I dag');
  Object.assign(slider, { type: 'range', min: '0', max: String(LAST_STEP), step: '1' });
  slider.setAttribute('aria-label', 'Måned');
  slider.addEventListener('input', () => {
    pause();
    setStep(+slider.value);
  });
  todayButton.addEventListener('click', () => {
    pause();
    setStep(LAST_STEP);
  });
  let playButton = null;
  if (!reducedMotion.matches) {
    playButton = createButton('ig tid-afspil', 'Afspil');
    playButton.addEventListener('click', () => (view.timer ? pause() : play()));
    buttons.append(playButton);
  }
  buttons.append(todayButton);
  return { slider, monthText, buttons, playButton };
};

const buildView = () => {
  stats = allStats();
  const section = createElement('section', 'tid');
  const top = createElement('div', 'q-top');
  const title = createElement('h2', null, TITLE);
  const caption = createElement('p', 'tid-tekst');
  const controls = buildControls();
  const chart = buildChart();
  title.tabIndex = -1;
  top.append(title);
  caption.setAttribute('role', 'status');
  caption.setAttribute('aria-live', 'polite');
  section.append(
    createReturnButton('mere'),
    top,
    createElement('p', 'tid-intro', 'Fem år med boller, en måned ad gangen.'),
    caption,
    controls.slider,
    controls.monthText,
    controls.buttons,
    chart.wrap,
    buildTable(),
  );
  view = { section, title, caption, chart, step: LAST_STEP, timer: 0, ...controls };
  return section;
};

const leave = () => {
  if (!view) return;
  pause();
  endMapView();
  view = null;
};

const installLeaveHook = () => {
  if (hookInstalled) return;
  hookInstalled = true;
  const previous = actions.routeViewChanged;
  actions.routeViewChanged = () => {
    previous?.();
    if (state.view !== 'tid') leave();
  };
};

const installEscapeHandler = () => {
  if (escapeHandlerInstalled) return;
  escapeHandlerInstalled = true;
  addEventListener(
    'keydown',
    e => {
      if (e.key !== 'Escape' || state.view !== 'tid') return;
      e.stopPropagation();
      actions.openMore(keyboardUsed());
    },
    true,
  );
};

export const openTimeMachine = fromKeyboard => {
  if (state.view === 'liste') state.listScrollTop = sheetContent.scrollTop;
  installLeaveHook();
  installEscapeHandler();
  leave();
  deselectPlace();
  state.view = 'tid';
  state.cameFromList = false;
  resetVote();
  updateToolbarButtons();
  sheet.setAttribute('aria-label', TITLE);
  setAddress('#tidsmaskinen');
  const section = buildView();
  startMapView();
  setStep(LAST_STEP);
  replaceSheetContent(() => sheetContent.replaceChildren(section));
  openSheet();
  if (fromKeyboard) view.title.focus({ preventScroll: true });
};
