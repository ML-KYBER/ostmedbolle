import { cheeseBank } from '../cheese/bank.js';
import { goalLine, nextHat, ownedHats } from './hats.js';

const SVG = 'http://www.w3.org/2000/svg';
const READ_MS = 4200;
const RETRY_MS = 700;

const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

const picture = (href, viewBox, className, place = {}) => {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', href);
  for (const [name, value] of Object.entries(place)) use.setAttribute(name, value);
  svg.append(use);
  return svg;
};

const named = hat => (hat.id === 'krone' ? 'kronen' : `en ${hat.name.toLowerCase()}`);
const within = (hat, bank) => (hat && bank >= hat.price ? hat : null);

export function setupHatGoal({ sprite, icon, busy, memory, say, go }) {
  const shop = document.querySelector('#kiosk');
  const mail = document.querySelector('#nyhed');
  const root = document.documentElement;
  const waiting = [];
  let seen = memory.read();
  let shown = cheeseBank();
  let dressed = null;
  let bought = false;
  let timer = 0;

  const block = make('div', 'by-maal');
  const count = make('span', '');
  const amount = make('p', 'by-din-ost');
  amount.append(picture(`${sprite}#ostskive`, '0 0 48 48', 'by-skive'), count);
  const line = make('p', 'by-naeste');
  const button = make('button', 'btn by-til-kiosk', 'Gå til Kiosken');
  button.type = 'button';
  button.addEventListener('click', go);
  block.append(amount, line, button);

  const remember = changes => (seen = memory.save(changes));
  const told = () => (Array.isArray(seen.til) ? seen.til : []);
  const know = hat => {
    if (hat && !told().includes(hat.id)) remember({ til: [...told(), hat.id] });
  };

  const blocked = () =>
    busy() ||
    root.classList.contains('jagt') ||
    (shop && !shop.hidden) ||
    (mail && !mail.hidden && !mail.classList.contains('vent'));

  const speak = () => {
    clearTimeout(timer);
    while (waiting.length && !waiting[0].holds()) waiting.shift();
    if (!waiting.length) return;
    if (blocked()) {
      timer = setTimeout(speak, RETRY_MS);
      return;
    }
    const { text, done } = waiting.shift();
    done?.();
    say(text, { calm: true, stay: READ_MS });
    if (waiting.length) timer = setTimeout(speak, RETRY_MS);
  };
  const tell = item => {
    if (waiting.some(other => other.text === item.text)) return;
    waiting.push(item);
    speak();
  };

  const wear = hat => {
    if (dressed === (hat?.id || null)) return;
    dressed = hat?.id || null;
    icon.querySelector('.by-hat')?.remove();
    if (hat)
      icon.append(
        picture(`${sprite}#hat-${hat.id}`, '11 -47 118 90', 'by-hat', {
          x: 0,
          y: -70,
          width: 140,
          height: 220,
        }),
      );
  };

  const refresh = bank => {
    shown = bank;
    count.textContent = `Din ost: ${bank}`;
    line.textContent = goalLine(bank);
    const hat = within(nextHat(), bank);
    if (hat && !told().includes(hat.id) && shop?.hidden)
      tell({
        text: `Du har ost nok til ${named(hat)} i Kiosken.`,
        holds: () => within(nextHat(), shown)?.id === hat.id && !told().includes(hat.id),
        done: () => {
          know(hat);
          remember({ ny: hat.id, hatte: 1 });
          refresh(shown);
        },
      });
    wear(hat && seen.ny === hat.id ? hat : null);
  };

  const onCheese = event => {
    const { change, source } = event.detail;
    if (source === 'hat' && change < 0) bought = true;
    if (source !== 'gade' || change < 1 || seen.hatte) return;
    tell({
      text: 'Ost bliver til hatte i Kiosken.',
      holds: () => !seen.hatte && !ownedHats().length && !within(nextHat(), cheeseBank()),
      done: () => remember({ hatte: 1 }),
    });
  };
  const onOpen = () => {
    waiting.length = 0;
    bought = false;
    remember({ ny: 0, hatte: 1 });
    wear(null);
  };
  const onShut = () => {
    const hat = nextHat();
    know(within(hat, cheeseBank()));
    if (!bought || !hat) return;
    bought = false;
    tell({ text: goalLine(cheeseBank()), holds: () => !root.classList.contains('jagt') });
  };
  const onSteal = () => {
    waiting.length = 0;
    bought = false;
  };
  const onHat = () => refresh(shown);

  document.addEventListener('ost:skift', onCheese);
  document.addEventListener('kiosk:aaben', onOpen);
  document.addEventListener('kiosk:lukket', onShut);
  document.addEventListener('kiosk:tyveri', onSteal);
  document.addEventListener('hat:skift', onHat);

  return {
    block,
    refresh,
    here: yes => (button.hidden = yes),
    words: () => (dressed ? `, nok til ${named(nextHat())}` : ''),
    dispose() {
      clearTimeout(timer);
      document.removeEventListener('ost:skift', onCheese);
      document.removeEventListener('kiosk:aaben', onOpen);
      document.removeEventListener('kiosk:lukket', onShut);
      document.removeEventListener('kiosk:tyveri', onSteal);
      document.removeEventListener('hat:skift', onHat);
      wear(null);
    },
  };
}
