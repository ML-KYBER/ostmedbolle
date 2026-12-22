import { symbolUse } from '../game/art.js';
import { CHEESE, LAND, PAGE } from '../game/lines.js';

const byId = id => document.getElementById(id);
const CIRCLE = 2 * Math.PI * 46;
const NAME_MS = 3600;
const NOTE_MS = 3000;

const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const onTap = (target, action) => {
  let tapped = -1000;
  target.addEventListener('pointerup', event => {
    if (event.isPrimary) return;
    tapped = performance.now();
    action(event);
  });
  target.addEventListener('click', event => {
    if (performance.now() - tapped > 400) action(event);
  });
};

export const createHud = ({ onAction }) => {
  const root = byId('hud'),
    goal = byId('maal'),
    goalText = byId('maal-tekst'),
    goalFar = byId('maal-langt'),
    needle = byId('maal-naal'),
    bank = byId('ost-tal'),
    chip = byId('ost-chip'),
    sixes = byId('sekstaller'),
    name = byId('skilt'),
    nameText = byId('skilt-navn'),
    nameSub = byId('skilt-under'),
    notes = byId('noter'),
    prompt = byId('tilbud'),
    tags = byId('flag'),
    glass = byId('glas'),
    ring = byId('glas-ring'),
    ringLabel = byId('glas-navn'),
    thumb = byId('vink'),
    status = byId('status'),
    flash = byId('blitz'),
    buttons = Object.fromEntries(
      ['kort', 'horn', 'kikkert', 'hjem', 'lyd'].map(id => [id, byId(`knap-${id}`)]),
    ),
    pool = [];
  let nameTimer = 0,
    promptAction = null,
    shownBank = null,
    counting = 0;

  onTap(goal, () => onAction('maal'));
  onTap(chip, () => onAction('tavle'));
  for (const [id, button] of Object.entries(buttons))
    if (id !== 'horn') onTap(button, () => onAction(id));
  const press = event => {
    if (event.button > 0) return;
    onAction('horn', { down: true });
  };
  buttons.horn.addEventListener('pointerdown', press);
  for (const kind of ['pointerup', 'pointercancel', 'pointerleave'])
    buttons.horn.addEventListener(kind, () => onAction('horn-op'));
  buttons.horn.addEventListener('click', event => {
    if (event.detail !== 0) return;
    onAction('horn', { down: true });
    setTimeout(() => onAction('horn-op'), 180);
  });
  onTap(prompt, event => {
    const pick = event.target.closest('button');
    if (pick && promptAction) promptAction(pick.dataset.valg);
  });

  const say = text => {
    status.textContent = text;
  };

  const settle = target => {
    cancelAnimationFrame(counting);
    if (shownBank === null || shownBank === target) {
      shownBank = target;
      bank.textContent = String(target);
      return;
    }
    const from = shownBank,
      start = performance.now(),
      long = Math.min(900, 220 + Math.abs(target - from) * 26);
    const tick = now => {
      const share = Math.min(1, (now - start) / long);
      shownBank = Math.round(from + (target - from) * share);
      bank.textContent = String(shownBank);
      if (share < 1) counting = requestAnimationFrame(tick);
    };
    counting = requestAnimationFrame(tick);
  };

  const nameGoal = () => {
    const words = [goalText.textContent, goalFar.textContent].filter(Boolean).join(' ');
    goal.setAttribute('aria-label', `${words}. ${PAGE.goal}`);
  };

  const api = {
    root,
    say,
    buttons,
    show(on) {
      root.hidden = !on;
    },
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
    setBank(value) {
      settle(value);
      chip.setAttribute('aria-label', `${value} oste. Opslagstavlen`);
    },
    setSixes(have) {
      if (sixes.childElementCount !== 3)
        sixes.replaceChildren(
          ...['ost', 'smoer', 'hvede'].map((id, i) => {
            const spot = make('i', 'seks');
            spot.dataset.sted = id;
            spot.append(symbolUse('ting', ['seks-ost', 'seks-smor', 'seks-bolle'][i]));
            return spot;
          }),
        );
      for (const spot of sixes.children)
        spot.classList.toggle('har', have.includes(spot.dataset.sted));
    },
    pop(count) {
      const pop = make('b', 'pop', `+${count}`);
      chip.append(pop);
      pop.addEventListener('animationend', () => pop.remove());
      setTimeout(() => pop.remove(), 1200);
      chip.classList.remove('hop');
      chip.getBoundingClientRect();
      chip.classList.add('hop');
    },
    name(title, sub = '', cheese = 0, { low = false } = {}) {
      clearTimeout(nameTimer);
      name.classList.toggle('lavt', low);
      nameText.textContent = title;
      nameSub.textContent = sub;
      name.classList.remove('vis');
      name.hidden = false;
      name.getBoundingClientRect();
      name.classList.add('vis');
      nameTimer = setTimeout(() => {
        name.classList.remove('vis');
        nameTimer = setTimeout(() => (name.hidden = true), 420);
      }, NAME_MS);
      say(`${title}. ${sub} ${cheese ? CHEESE.reward(cheese) : ''}`);
    },
    note(text, art = null, cheese = 0) {
      const line = make('p', 'note');
      if (art) line.append(symbolUse(art[0], art[1]));
      line.append(make('span', '', text));
      if (cheese) line.append(make('b', '', `+${cheese}`));
      notes.append(line);
      while (notes.childElementCount > 2) notes.firstChild.remove();
      setTimeout(() => line.classList.add('ud'), NOTE_MS);
      setTimeout(() => line.remove(), NOTE_MS + 350);
      say(cheese ? `${text}. ${CHEESE.reward(cheese)}` : text);
    },
    ask(choices, action) {
      const key = choices ? choices.map(choice => choice.label).join('|') : '';
      if (prompt.dataset.key === key) {
        promptAction = action;
        return;
      }
      prompt.dataset.key = key;
      promptAction = action;
      prompt.hidden = !choices;
      prompt.replaceChildren(
        ...(choices ?? []).map(({ id, label, soft, hold }) => {
          const button = make('button', `knap${soft ? ' lys' : ''}${hold ? ' hold' : ''}`, label);
          button.type = 'button';
          button.dataset.valg = id;
          if (hold) {
            button.addEventListener('pointerdown', press);
            for (const kind of ['pointerup', 'pointercancel', 'pointerleave'])
              button.addEventListener(kind, () => onAction('horn-op'));
          }
          return button;
        }),
      );
      if (choices) say(choices.map(choice => choice.label).join(', '));
    },
    answer(id) {
      if (!prompt.hidden) promptAction?.(id ?? prompt.querySelector('button')?.dataset.valg);
    },
    setPull(share, strain) {
      prompt.style.setProperty('--fyld', share.toFixed(3));
      prompt.style.setProperty('--spaending', strain.toFixed(3));
      prompt.classList.toggle('stram', strain > 0.72);
    },
    flash() {
      flash.classList.remove('vis');
      flash.getBoundingClientRect();
      flash.classList.add('vis');
    },
    get asking() {
      return !prompt.hidden;
    },
    setTags(list) {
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
    },
    setGlasses(on) {
      glass.hidden = !on;
      buttons.kikkert.setAttribute('aria-pressed', String(on));
      root.classList.toggle('kigger', on);
      if (!on) api.setRing(0, '');
    },
    setRing(share, label) {
      ring.style.strokeDashoffset = String(CIRCLE * (1 - share));
      if (ringLabel.textContent !== label) ringLabel.textContent = label;
    },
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
  ring.style.strokeDasharray = String(CIRCLE);
  api.setRing(0, '');
  buttons.kort.setAttribute('aria-label', PAGE.chart);
  buttons.horn.setAttribute('aria-label', PAGE.horn);
  buttons.kikkert.setAttribute('aria-label', PAGE.look);
  prompt.setAttribute('aria-label', LAND.go);
  return api;
};
