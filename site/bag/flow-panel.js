import { fadeWhenScrolls } from '../assets/js/core/scroll-fade.js';
import { make } from '../assets/js/core/elements.js';
import { STEPS } from './steps/list.js';

const LAST = STEPS.length - 1;

export const createPanel = refs => {
  const lockScroll = on => document.documentElement.classList.toggle('bager', on);

  const buildDots = () => {
    for (const step of STEPS) {
      const dot = make('li', 'prik');
      dot.dataset.trin = step.id;
      refs.prikker.append(dot);
    }
  };

  const markDots = (index, completed) => {
    [...refs.prikker.children].forEach((dot, i) => {
      if (i === index) dot.setAttribute('aria-current', 'step');
      else dot.removeAttribute('aria-current');
      dot.classList.toggle('klar', completed.has(STEPS[i].id) && i !== index);
    });
  };

  buildDots();
  fadeWhenScrolls(refs.rulle);

  return {
    lockScroll,
    phase: name => {
      refs.root.dataset.fase = name;
      refs.aaben.hidden = name !== 'aaben';
      refs.trin.hidden = name !== 'trin';
      refs.dom.hidden = name !== 'dom';
      lockScroll(name !== 'dom');
      if (name !== 'dom') scrollTo(0, 0);
    },
    title: index => {
      const { id, title } = STEPS[index];
      refs.root.dataset.trin = id;
      refs.titel.textContent = title;
      refs.taeller.textContent = `${title}, trin ${index + 1} af ${STEPS.length}`;
    },
    mark: (index, completed) => {
      refs.tilbage.disabled = index <= 0;
      refs.naeste.disabled = !completed.has(STEPS[index].id);
      refs.naeste.textContent = index === LAST ? 'Se dommen' : 'Næste';
      markDots(index, completed);
    },
    clear: () => {
      refs.krop.replaceChildren();
      refs.hint.textContent = '';
    },
  };
};
