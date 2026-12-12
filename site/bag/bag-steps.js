import {
  BUTTERS,
  CHEESES,
  CUTS,
  DOUGHS,
  RANGES,
  TOPPINGS,
  ovenText,
  proofText,
  thicknessText,
} from './bake-options.js';
import { browning, browningBand, proofWindow } from './bake-rules.js';

const BAND_TEXT = {
  raa: 'rå',
  bleg: 'bleg',
  gylden: 'gylden',
  moerk: 'mørk',
  svedet: 'svedet',
  braendt: 'brændt',
};

const STEPS = [
  { id: 'dej', title: 'Dej', chips: { field: 'dough', options: DOUGHS } },
  {
    id: 'haevning',
    title: 'Hævning',
    sliders: [{ field: 'proof', label: 'Hævetid', range: RANGES.proof, format: proofText }],
    hint: c => {
      const [low, high] = proofWindow(c.dough);
      return `${DOUGHS[c.dough].label} kan lide ${low} til ${high} timer.`;
    },
  },
  {
    id: 'ovn',
    title: 'Ovn',
    sliders: [
      { field: 'temp', label: 'Varme', range: RANGES.temp, format: v => `${v} °C` },
      { field: 'minutes', label: 'Tid', range: RANGES.minutes, format: v => `${v} min.` },
    ],
    hint: c => `Skorpen er ${BAND_TEXT[browningBand(browning(c)).id]}.`,
  },
  { id: 'skaering', title: 'Skæring', chips: { field: 'cut', options: CUTS } },
  { id: 'smoer', title: 'Smør', chips: { field: 'butter', options: BUTTERS } },
  {
    id: 'ost',
    title: 'Ost',
    chips: { field: 'cheese', options: CHEESES },
    sliders: [
      {
        field: 'thickness',
        label: 'Skivens tykkelse',
        range: RANGES.thickness,
        format: thicknessText,
      },
    ],
  },
  { id: 'topping', title: 'Topping', chips: { field: 'topping', options: TOPPINGS } },
];

export const STEP_TITLES = STEPS.map(step => step.title);
export const OVEN_SUMMARY = ovenText;

const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

const buildChips = (step, onPick) => {
  const row = element('div', 'chips');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', step.title);
  step.chips.options.forEach((option, index) => {
    const chip = element('button', 'chip', option.label);
    chip.type = 'button';
    chip.dataset.field = step.chips.field;
    chip.dataset.value = String(index);
    chip.addEventListener('click', () => onPick(step.chips.field, index));
    row.append(chip);
  });
  return row;
};

const buildSlider = (spec, onPick) => {
  const wrap = element('div', 'regler');
  const id = `regler-${spec.field}`;
  const label = element('label', null, spec.label);
  label.htmlFor = id;
  const output = element('output');
  output.htmlFor = id;
  output.dataset.output = spec.field;
  const input = element('input');
  input.type = 'range';
  input.id = id;
  input.min = spec.range.min;
  input.max = spec.range.max;
  input.step = spec.range.step;
  input.dataset.field = spec.field;
  input.addEventListener('input', () => onPick(spec.field, Number(input.value)));
  const head = element('div', 'regler-hoved');
  head.append(label, output);
  wrap.append(head, input);
  return wrap;
};

export const buildSteps = (container, onPick) => {
  const nodes = STEPS.map(step => {
    const section = element('section', 'trin');
    section.dataset.trin = step.id;
    section.append(element('h2', null, step.title));
    if (step.chips) section.append(buildChips(step, onPick));
    for (const spec of step.sliders ?? []) section.append(buildSlider(spec, onPick));
    if (step.hint) section.append(element('p', 'hint'));
    container.append(section);
    return section;
  });
  const sliders = STEPS.flatMap(step => step.sliders ?? []);

  return {
    nodes,
    show: choices => {
      for (const chip of container.querySelectorAll('.chip')) {
        const on = choices[chip.dataset.field] === Number(chip.dataset.value);
        chip.setAttribute('aria-pressed', String(on));
      }
      for (const spec of sliders) {
        const input = container.querySelector(`input[data-field="${spec.field}"]`);
        if (document.activeElement !== input || input.value !== String(choices[spec.field])) {
          input.value = choices[spec.field];
        }
        container.querySelector(`output[data-output="${spec.field}"]`).textContent = spec.format(
          choices[spec.field],
        );
      }
      STEPS.forEach((step, index) => {
        const hint = nodes[index].querySelector('.hint');
        if (hint) hint.textContent = step.hint(choices);
      });
    },
  };
};
