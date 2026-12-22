import { symbolUse } from '../game/art.js';
import { NAMES } from '../game/lines.js';

const FACES = {
  kaptajn: ['folk', 'kaptajn-daase'],
  peger: ['folk', 'kaptajn-peger'],
  roert: ['folk', 'kaptajn-roert'],
  moeller: ['folk', 'moeller'],
  skorpe: ['folk', 'skorpe'],
  krakost: ['folk', 'krakost'],
  maage: ['folk', 'maage-skrig'],
};
const WHO = { peger: 'kaptajn', roert: 'kaptajn' };
const TYPE_MS = 26;
const SHORTEST = 2600;
const PER_LETTER = 52;

export const createRadio = ({ sound, still }) => {
  const box = document.getElementById('radio'),
    face = document.getElementById('radio-ansigt'),
    who = document.getElementById('radio-navn'),
    shown = document.getElementById('radio-sagt'),
    rest = document.getElementById('radio-rest'),
    live = document.getElementById('radio-status'),
    line = [];
  let now = null,
    age = 0,
    quiet = 0,
    paused = false;

  const show = item => {
    now = item;
    age = 0;
    const [sheet, id] = FACES[item.who] ?? FACES.kaptajn,
      person = WHO[item.who] ?? item.who,
      picture = symbolUse(sheet, id);
    picture.setAttribute('viewBox', '12 24 96 96');
    picture.firstChild.setAttribute('width', '120');
    picture.firstChild.setAttribute('height', '160');
    face.replaceChildren(picture);
    who.textContent = NAMES[person] ?? '';
    shown.textContent = still ? item.text : '';
    rest.textContent = still ? '' : item.text;
    live.textContent = `${NAMES[person] ?? ''}: ${item.text}`;
    box.hidden = false;
    box.classList.remove('ud');
    sound.play('radio');
    sound.play('tale', { who: person });
  };

  const hide = () => {
    now = null;
    box.classList.add('ud');
    setTimeout(() => {
      if (!now) box.hidden = true;
    }, 220);
    quiet = 0.35;
  };

  box.addEventListener('click', () => {
    if (now) age = Math.max(age, now.hold - 0.05);
  });

  return {
    get talking() {
      return now !== null || line.length > 0;
    },
    say(text, { who: speaker = 'kaptajn', urgent = false, then } = {}) {
      const item = {
        text,
        who: speaker,
        then,
        hold: Math.max(SHORTEST, 900 + text.length * PER_LETTER) / 1000,
      };
      if (urgent) {
        line.length = 0;
        show(item);
      } else if (line.length < 4) line.push(item);
    },
    tell(texts, options = {}) {
      texts.forEach((text, i) =>
        this.say(text, { ...options, then: i === texts.length - 1 ? options.then : undefined }),
      );
    },
    clear() {
      line.length = 0;
      if (now) hide();
    },
    pause(on) {
      paused = on;
    },
    update(dt) {
      if (paused) return;
      quiet = Math.max(0, quiet - dt);
      if (!now) {
        if (line.length && quiet <= 0) show(line.shift());
        return;
      }
      age += dt;
      if (!still) {
        const count = Math.min(now.text.length, Math.floor((age * 1000) / TYPE_MS));
        if (shown.textContent.length !== count) {
          shown.textContent = now.text.slice(0, count);
          rest.textContent = now.text.slice(count);
        }
      }
      if (age < now.hold) return;
      const { then } = now;
      hide();
      then?.();
    },
  };
};
