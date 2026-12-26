import { byId, make } from '../../assets/js/core/elements.js';
import { PAGE } from '../game/lines.js';
import { createCounter } from './counter.js';
import { holdsHorn, onTap } from './elements.js';
import { createNotices } from './notices.js';
import { createPrompt } from './prompt.js';

const CIRCLE = 2 * Math.PI * 46;

const createCompass = () => {
  const goal = byId('maal');
  const goalText = byId('maal-tekst');
  const goalFar = byId('maal-langt');
  const needle = byId('maal-naal');

  const nameGoal = () => {
    const words = [goalText.textContent, goalFar.textContent].filter(Boolean).join(' ');
    goal.setAttribute('aria-label', `${words}. ${PAGE.goal}`);
  };

  return {
    setGoal(text) {
      if (goalText.textContent !== text) goalText.textContent = text;
      nameGoal();
    },
    setNeedle(turn, metres) {
      needle.style.transform = turn === null ? '' : `rotate(${turn.toFixed(2)}rad)`;
      needle.hidden = turn === null;
      const text = metres === null ? '' : `${Math.max(0, Math.round(metres / 5) * 5)} m`;
      if (goalFar.textContent === text) return;
      goalFar.textContent = text;
      nameGoal();
    },
  };
};

const createTags = () => {
  const tags = byId('flag');
  const pool = [];
  return list => {
    while (pool.length < list.length) {
      const tag = make('span', 'flag');
      tag.append(make('i'), make('b'));
      tags.append(tag);
      pool.push(tag);
    }
    pool.forEach((tag, i) => {
      const item = list[i];
      tag.hidden = !item;
      if (!item) return;
      tag.style.transform = `translate(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px)`;
      tag.className = `flag ${item.kind}`;
      const text = tag.lastChild;
      if (text.textContent !== item.text) text.textContent = item.text;
    });
  };
};

const createGlasses = ({ root, button }) => {
  const glass = byId('glas');
  const ring = byId('glas-ring');
  const ringLabel = byId('glas-navn');

  const setRing = (share, label) => {
    ring.style.strokeDashoffset = String(CIRCLE * (1 - share));
    if (ringLabel.textContent !== label) ringLabel.textContent = label;
  };

  ring.style.strokeDasharray = String(CIRCLE);
  setRing(0, '');

  return {
    setRing,
    setGlasses(on) {
      glass.hidden = !on;
      button.setAttribute('aria-pressed', String(on));
      root.classList.toggle('kigger', on);
      if (!on) setRing(0, '');
    },
  };
};

const wireButtons = ({ goal, chip, buttons, onAction }) => {
  onTap(goal, () => onAction('maal'));
  onTap(chip, () => onAction('tavle'));
  for (const [id, button] of Object.entries(buttons))
    if (id !== 'horn') onTap(button, () => onAction(id));
  holdsHorn(buttons.horn, onAction);
  buttons.horn.addEventListener('click', event => {
    if (event.detail !== 0) return;
    onAction('horn', { down: true });
    setTimeout(() => onAction('horn-op'), 180);
  });
  buttons.kort.setAttribute('aria-label', PAGE.chart);
  buttons.horn.setAttribute('aria-label', PAGE.horn);
  buttons.kikkert.setAttribute('aria-label', PAGE.look);
};

export const createHud = ({ onAction }) => {
  const root = byId('hud');
  const thumb = byId('vink');
  const flash = byId('blitz');
  const buttons = Object.fromEntries(
    ['kort', 'horn', 'kikkert', 'hjem', 'lyd'].map(id => [id, byId(`knap-${id}`)]),
  );
  wireButtons({ goal: byId('maal'), chip: byId('ost-chip'), buttons, onAction });
  const notices = createNotices();
  const prompt = createPrompt({ onAction, say: notices.say });

  return {
    root,
    buttons,
    ...notices,
    ...createCompass(),
    ...createCounter(),
    ...createGlasses({ root, button: buttons.kikkert }),
    show(on) {
      root.hidden = !on;
    },
    ask: prompt.ask,
    answer: prompt.answer,
    setPull: prompt.setPull,
    get asking() {
      return prompt.asking();
    },
    flash() {
      flash.classList.remove('vis');
      flash.getBoundingClientRect();
      flash.classList.add('vis');
    },
    setTags: createTags(),
    pulse(id, on) {
      buttons[id].classList.toggle('kald', on);
    },
    setSound(on) {
      buttons.lyd.setAttribute('aria-pressed', String(on));
      buttons.lyd.setAttribute('aria-label', on ? PAGE.mute : PAGE.sound);
    },
    teach(kind) {
      thumb.hidden = !kind;
      thumb.dataset.slags = kind ?? '';
    },
    setHome(label) {
      buttons.hjem.setAttribute('aria-label', label);
    },
  };
};
